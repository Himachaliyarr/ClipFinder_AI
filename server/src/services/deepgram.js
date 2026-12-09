import fs from 'node:fs';
import path from 'node:path';
import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import { config } from '../config/settings.js';
const execFileAsync=promisify(execFile);
const DEEPGRAM_URL='https://api.deepgram.com/v1/listen';
const SARVAM_URL='https://api.sarvam.ai/speech-to-text';
const ffmpegPath=config.ffmpegPath;
const ffprobePath=config.ffprobePath;
const SAMPLE_RATE=16000;
const PCM_BYTES_PER_SECOND=SAMPLE_RATE*2;
const DEEPGRAM_CHUNK_SECONDS=120;
const OTHER_CHUNK_SECONDS=25;
const DEEPGRAM_CHUNK_OVERLAP_SECONDS=3;
const PROVIDER_TIMEOUT_MS=90000;
const YOUTUBE_TRANSCRIPTION_CONCURRENCY=2;

export async function splitAudio(inputPath,outDir,signal,chunkSeconds=getChunkSeconds(),onProgress){
  // Chunk long recordings so provider limits and retries do not require re-uploading the full file.
  await fs.promises.mkdir(outDir,{recursive:true});
  const {stdout}=await execFileAsync(ffprobePath,['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',inputPath],{signal});
  const duration=Number(stdout.trim()); if(!duration) throw new Error('Could not read audio duration; ensure ffmpeg/ffprobe is installed');
  const files=[];
  const totalChunks=Math.ceil(duration/chunkSeconds);
  for(let start=0,index=0;start<duration;start+=chunkSeconds,index++){
    if(signal?.aborted) throw signal.reason || new Error('Audio splitting cancelled');
    const out=path.join(outDir,`chunk-${String(index).padStart(4,'0')}.mp3`);
    await execFileAsync(ffmpegPath,['-y','-ss',String(start),'-i',inputPath,'-t',String(chunkSeconds),'-vn','-ac','1','-ar',String(SAMPLE_RATE),'-b:a','48k',out],{signal});
    const chunkDuration=Math.min(chunkSeconds,duration-start);
    files.push({path:out,offset:start,index,duration:chunkDuration});
    await onProgress?.({
      progress:15+Math.floor(((start+chunkDuration)/duration)*5),
      message:`Prepared audio chunk ${index+1} of ${totalChunks}`
    });
  }
  return {files,duration};
}
function getTranscriptionProvider(){
  const provider=config.sttProvider;
  if(!['deepgram','sarvam','both'].includes(provider)) throw new Error('STT_PROVIDER must be deepgram, sarvam, or both');
  return provider;
}
function getChunkSeconds(provider=getTranscriptionProvider()){
  return provider==='deepgram'?DEEPGRAM_CHUNK_SECONDS:OTHER_CHUNK_SECONDS;
}
function requireProviderKeys(){
  const provider=getTranscriptionProvider();
  if(provider!=='sarvam'&&!config.deepgramApiKey) throw new Error('DEEPGRAM_API_KEY is missing');
  if(provider!=='deepgram'&&!config.sarvamApiKey) throw new Error('SARVAM_API_KEY is missing');
  return provider;
}
async function transcribeDeepgramAudio(audio,contentType,signal){
  const key=config.deepgramApiKey;
  const params=new URLSearchParams({model:config.deepgramModel,language:'multi',smart_format:'true',diarize:'true'});
  let response;
  try {
    response=await fetch(`${DEEPGRAM_URL}?${params}`,{
      method:'POST',
      headers:{Authorization:`Token ${key}`,'Content-Type':contentType},
      signal,
      body:audio
    });
  } catch (error) {
    throw new Error(`Deepgram request failed before receiving a response: ${error.message}`, { cause: error });
  }
  const data=await response.json(); if(!response.ok) throw new Error(`Deepgram ${response.status}: ${JSON.stringify(data)}`);
  return data;
}
async function transcribeSarvamAudio(audio,fileName,contentType,signal){
  const form=new FormData();
  form.append('file',new Blob([audio],{type:contentType}),fileName);
  form.append('model','saaras:v4');
  form.append('mode',config.sarvamMode);
  form.append('with_timestamps','true');
  const response=await fetch(SARVAM_URL,{
    method:'POST',
    headers:{'api-subscription-key':config.sarvamApiKey},
    signal,
    body:form
  });
  const data=await response.json();
  if(!response.ok) throw new Error(`Sarvam ${response.status}: ${JSON.stringify(data)}`);
  return data;
}
export function parseDeepgramResponse(data,offset=0,duration=Infinity){
  const channel=data?.results?.channels?.[0];
  const alternative=channel?.alternatives?.[0];
  const segments=(alternative?.words||[]).flatMap(word=>{
    const start=Number(word.start)+offset,end=Number(word.end)+offset;
    const text=(word.punctuated_word||word.word||'').trim();
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||start>=duration||!text) return [];
    return [{start,end:Math.min(duration,end),text,speaker:word.speaker??null,language:word.language||null,timingType:'word'}];
  });
  return {transcript:alternative?.transcript||'',language:alternative?.languages?.join(',')||null,segments};
}
export function reconcileChunkSpeakerIds(previousSegments,currentSegments,overlapStart,overlapEnd,nextSpeakerId=0){
  // Match speaker labels only within overlapping audio, where the same voices can be compared.
  const pairScores=new Map();
  for(const current of currentSegments){
    if(current.speaker===null||current.speaker===undefined||current.start>=overlapEnd||current.end<=overlapStart) continue;
    for(const previous of previousSegments){
      if(previous.speaker===null||previous.speaker===undefined||previous.start>=overlapEnd||previous.end<=overlapStart) continue;
      const overlap=Math.min(current.end,previous.end,overlapEnd)-Math.max(current.start,previous.start,overlapStart);
      if(overlap<=0) continue;
      const currentKey=String(current.speaker);
      const previousKey=String(previous.speaker);
      const key=JSON.stringify([currentKey,previousKey]);
      pairScores.set(key,(pairScores.get(key)||0)+overlap);
    }
  }
  const pairs=[...pairScores].map(([key,score])=>({keys:JSON.parse(key),score}))
    .sort((a,b)=>b.score-a.score);
  const speakerMap=new Map();
  const assignedGlobalSpeakers=new Set();
  for(const {keys:[currentKey,previousKey]} of pairs){
    if(speakerMap.has(currentKey)||assignedGlobalSpeakers.has(previousKey)) continue;
    speakerMap.set(currentKey,previousSegments.find(segment=>String(segment.speaker)===previousKey).speaker);
    assignedGlobalSpeakers.add(previousKey);
  }
  const localSpeakers=[...new Map(currentSegments
    .filter(segment=>segment.speaker!==null&&segment.speaker!==undefined)
    .map(segment=>[String(segment.speaker),segment]))
    .entries()]
    .sort((a,b)=>a[1].start-b[1].start);
  for(const [speakerKey] of localSpeakers){
    if(!speakerMap.has(speakerKey)) speakerMap.set(speakerKey,nextSpeakerId++);
  }
  return {
    segments:currentSegments.map(segment=>({
      ...segment,
      speaker:segment.speaker===null||segment.speaker===undefined
        ? null
        : speakerMap.get(String(segment.speaker))
    })),
    nextSpeakerId
  };
}
export function removeTranscriptOverlap(previousTranscript,currentTranscript,maxOverlapWords=32){
  const previousWords=String(previousTranscript||'').trim().split(/\s+/).filter(Boolean);
  const currentWords=String(currentTranscript||'').trim().split(/\s+/).filter(Boolean);
  const normalize=word=>word.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const maxOverlap=Math.min(maxOverlapWords,previousWords.length,currentWords.length);
  for(let count=maxOverlap;count>0;count--){
    const previousTail=previousWords.slice(-count).map(normalize);
    const currentHead=currentWords.slice(0,count).map(normalize);
    if(previousTail.every((word,index)=>word&&word===currentHead[index])){
      return currentWords.slice(count).join(' ');
    }
  }
  return currentWords.join(' ');
}
export function parseSarvamResponse(data,offset=0,duration=Infinity){
  const transcript=String(data?.transcript||'').trim();
  const timestamps=data?.timestamps;
  const segments=[];
  if(Array.isArray(timestamps?.start_time_seconds)&&Array.isArray(timestamps?.end_time_seconds)){
    timestamps.start_time_seconds.forEach((value,index)=>{
      const start=Number(value)+offset,end=Number(timestamps.end_time_seconds[index])+offset;
      const text=String(timestamps.words?.[index]||timestamps.chunks?.[index]||'').trim();
      if(Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end>start&&start<duration&&text){
        const boundedEnd=Math.min(duration,end);
        const words=text.split(/\s+/).filter(Boolean);
        const durationPerWord=(boundedEnd-start)/Math.max(words.length,1);
        words.forEach((word,wordIndex)=>{
          segments.push({
            start:start+(durationPerWord*wordIndex),
            end:wordIndex===words.length-1?boundedEnd:start+(durationPerWord*(wordIndex+1)),
            text:word,
            speaker:null,
            language:data?.language_code||null,
            timingType:'word'
          });
        });
      }
    });
  }
  return {transcript,language:data?.language_code||null,segments};
}
export function groupTranscriptSegments(segments){
  const grouped=[];
  let current=null;
  const flush=()=>{
    if(current) grouped.push(current);
    current=null;
  };
  for(const segment of [...segments].sort((a,b)=>a.start-b.start)){
    const speakerChanged=current?.speaker!==null&&current?.speaker!==undefined
      &&segment.speaker!==null&&segment.speaker!==undefined
      &&current.speaker!==segment.speaker;
    if(speakerChanged) flush();
    if(!current){
      current={start:segment.start,end:segment.end,text:segment.text,speaker:segment.speaker??null,language:segment.language??null,timingType:'sentence'};
    }else{
      current.end=segment.end;
      current.text=`${current.text} ${segment.text}`;
      current.speaker??=segment.speaker??null;
      current.language??=segment.language??null;
    }
    if(/[.!?…\u0964\u0965]["'”’)\]}]*$/u.test(segment.text.trim())) flush();
  }
  flush();
  return grouped;
}
export async function transcribeAudioChunk(audio,offset,duration,contentType,fileName,signal,chunkDuration){
  if(signal?.aborted) throw signal.reason||new Error('Transcription cancelled');
  const provider=getTranscriptionProvider();
  const controller=new AbortController();
  const cancel=()=>controller.abort(signal.reason||new Error('Transcription cancelled'));
  signal?.addEventListener('abort',cancel,{once:true});
  const providerLabel=provider==='both'?'Deepgram and Sarvam':provider==='sarvam'?'Sarvam':'Deepgram';
  const timeout=setTimeout(()=>controller.abort(new Error(`${providerLabel} transcription timed out after 90 seconds`)),PROVIDER_TIMEOUT_MS);
  try{
    const [deepgramData,sarvamData]=await Promise.all([
      provider!=='sarvam'?transcribeDeepgramAudio(audio,contentType,controller.signal):Promise.resolve(null),
      provider!=='deepgram'?transcribeSarvamAudio(audio,fileName,contentType,controller.signal):Promise.resolve(null)
    ]);
    const deepgram=deepgramData?parseDeepgramResponse(deepgramData,offset,duration):null;
    const sarvam=sarvamData?parseSarvamResponse(sarvamData,offset,duration):null;
    if(deepgram&&!deepgram.segments.length&&deepgram.transcript){
      deepgram.segments.push({start:offset,end:Math.min(duration,offset+(chunkDuration??getChunkSeconds(provider))),text:deepgram.transcript,speaker:null,timingType:'chunk'});
    }
    if(sarvam&&!sarvam.segments.length&&sarvam.transcript){
      sarvam.segments.push({start:offset,end:Math.min(duration,offset+(chunkDuration??getChunkSeconds(provider))),text:sarvam.transcript,speaker:null,language:sarvam.language,timingType:'chunk'});
    }
    return {deepgram,sarvam};
  }catch(error){
    controller.abort(error);
    throw error;
  }finally{
    clearTimeout(timeout);
    signal?.removeEventListener('abort',cancel);
  }
}
function pcmToWav(pcm){
  const wav=Buffer.alloc(44+pcm.length);
  wav.write('RIFF',0);
  wav.writeUInt32LE(36+pcm.length,4);
  wav.write('WAVE',8);
  wav.write('fmt ',12);
  wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);
  wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(SAMPLE_RATE,24);
  wav.writeUInt32LE(PCM_BYTES_PER_SECOND,28);
  wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34);
  wav.write('data',36);
  wav.writeUInt32LE(pcm.length,40);
  pcm.copy(wav,44);
  return wav;
}
export function getPcmStreamProgress(chunksYielded,pendingBytes,bytesPerChunk,totalDuration){
  if(Number.isFinite(totalDuration)&&totalDuration>0){
    const receivedSeconds=(chunksYielded*bytesPerChunk+pendingBytes)/PCM_BYTES_PER_SECOND;
    return Math.min(30,20+Math.floor(Math.min(receivedSeconds/totalDuration,1)*10));
  }
  const chunkFraction=Math.min(pendingBytes/bytesPerChunk,1);
  return Math.min(90,20+chunksYielded*3+Math.floor(chunkFraction*2));
}
export function getYouTubeTranscriptionProgress(completedSeconds,totalDuration){
  if(Number.isFinite(totalDuration)&&totalDuration>0){
    return Math.min(95,20+Math.floor(Math.min(completedSeconds/totalDuration,1)*75));
  }
  return Math.min(90,20+Math.floor(completedSeconds/120)*3);
}
export function getChunkedTranscriptionProgress(completedChunks,totalChunks){
  if(!Number.isSafeInteger(completedChunks)||completedChunks<0
    ||!Number.isSafeInteger(totalChunks)||totalChunks<=0){
    throw new RangeError('Transcription chunk counts are invalid');
  }
  return 20+Math.floor((Math.min(completedChunks,totalChunks)*75)/totalChunks);
}
export async function forEachConcurrent(iterable,concurrency,processItem,onComplete,onError){
  if(!Number.isInteger(concurrency)||concurrency<1) throw new RangeError('Concurrency must be a positive integer');
  const pending=new Set();
  let nextIndex=0;
  let firstError;
  const completeOne=async()=>{
    const outcome=await Promise.race(pending);
    pending.delete(outcome.task);
    if(outcome.error) throw outcome.error;
    await onComplete?.(outcome.value,outcome.index);
  };
  try{
    for await(const item of iterable){
      if(firstError) throw firstError;
      const index=nextIndex++;
      let task;
      task=Promise.resolve()
        .then(()=>processItem(item,index))
        .then(value=>({task,index,value}))
        .catch(error=>{
          if(!firstError){
            firstError=error;
            onError?.(error);
          }
          return {task,index,error};
        });
      pending.add(task);
      if(pending.size>=concurrency) await completeOne();
    }
    while(pending.size) await completeOne();
  }catch(error){
    if(!firstError){
      firstError=error;
      onError?.(error);
    }
    await Promise.all(pending);
    throw firstError;
  }
}
async function* streamPcmChunks(audioUrl,signal,chunkSeconds,overlapSeconds=0,totalDuration){
  const child=spawn(ffmpegPath,['-nostdin','-v','error','-rw_timeout','30000000','-i',audioUrl,'-vn','-ac','1','-ar',String(SAMPLE_RATE),'-f','s16le','-acodec','pcm_s16le','pipe:1'],{
    windowsHide:true,
    stdio:['ignore','pipe','ignore'],
    ...(signal?{signal}:{})
  });
  let processFailure=null;
  const closed=new Promise(resolve=>{
    child.once('error',error=>{processFailure=error;resolve();});
    child.once('close',code=>{
      if(code!==0) processFailure=new Error('YouTube audio stream conversion failed');
      resolve();
    });
  });
  const bytesPerChunk=PCM_BYTES_PER_SECOND*chunkSeconds;
  const overlapBytes=PCM_BYTES_PER_SECOND*overlapSeconds;
  let pending=Buffer.alloc(0);
  let chunkOffset=0;
  let chunksYielded=0;
  let lastReportedProgress=20;
  const reportProgress=async()=>{
    const progress=getPcmStreamProgress(chunksYielded,pending.length,bytesPerChunk,totalDuration);
    if(progress<=lastReportedProgress) return null;
    lastReportedProgress=progress;
    return {
      type:'progress',
      progress,
      message:`Streaming YouTube audio (${Math.floor(chunkOffset+pending.length/PCM_BYTES_PER_SECOND)} seconds received)`
    };
  };
  try{
    for await(const data of child.stdout){
      if(signal?.aborted) throw signal.reason||new Error('YouTube transcription cancelled');
      pending=Buffer.concat([pending,data]);
      while(pending.length>=bytesPerChunk){
        const progress=await reportProgress();
        if(progress) yield progress;
        yield {
          type:'chunk',
          pcm:pending.subarray(0,bytesPerChunk),
          offset:chunkOffset,
          uniqueStart:chunkOffset+(chunksYielded?overlapSeconds:0)
        };
        pending=pending.subarray(bytesPerChunk-overlapBytes);
        chunkOffset+=(bytesPerChunk-overlapBytes)/PCM_BYTES_PER_SECOND;
        chunksYielded++;
      }
      const progress=await reportProgress();
      if(progress) yield progress;
    }
    await closed;
    if(processFailure) throw processFailure;
    if(pending.length&&(!chunksYielded||pending.length>overlapBytes)){
      const progress=await reportProgress();
      if(progress) yield progress;
      yield {
        type:'chunk',
        pcm:pending,
        offset:chunkOffset,
        uniqueStart:chunkOffset+(chunksYielded?overlapSeconds:0)
      };
    }
  }catch(error){
    if(signal?.aborted) throw signal.reason||error;
    throw new Error('Could not stream audio from the YouTube link', {cause:error});
  }finally{
    if(child.exitCode===null&&child.signalCode===null) child.kill();
  }
}
export function combineChunkResults(results,duration){
  const provider=getTranscriptionProvider();
  const deepgramResults=results.map(result=>result.deepgram).filter(Boolean);
  const sarvamResults=results.map(result=>result.sarvam).filter(Boolean);
  const deepgramTranscript=deepgramResults.map(result=>result.transcript).filter(Boolean).join(' ').trim();
  const sarvamTranscript=sarvamResults.map(result=>result.transcript).filter(Boolean).join(' ').trim();
  const deepgramSegments=deepgramResults.flatMap(result=>result.segments)
    .filter(segment=>segment.timingType==='word');
  const sarvamSegments=sarvamResults.flatMap(result=>result.segments)
    .filter(segment=>segment.timingType==='word');
  return {
    transcript:deepgramTranscript||sarvamTranscript,
    deepgramTranscript,
    sarvamTranscript,
    sarvamSegments,
    segments:deepgramSegments.length?deepgramSegments:sarvamSegments,
    language:results.map(result=>result.deepgram?.language||result.sarvam?.language).find(Boolean)||null,
    duration,
    providers:provider==='both'?['deepgram','sarvam']:[provider],
    timingNote:provider==='sarvam'
      ? 'Sarvam provides phrase/chunk timing; word-level timestamps and speaker labels are not available.'
      : provider==='both'
        ? 'Deepgram word timings are grouped into sentence and speaker segments; Sarvam provides a separate transcript with phrase/chunk timing.'
        : 'Deepgram word timings are grouped into sentence and speaker segments.'
  };
}
export async function transcribeLongAudio(audioPath,workDir,signal,onProgress){
  requireProviderKeys();
  const chunkSeconds=getChunkSeconds();
  const {files,duration}=await splitAudio(
    audioPath,
    path.join(workDir,'stt-chunks'),
    signal,
    chunkSeconds,
    onProgress
  );
  const results=[];
  let lastProgress=20;
  await onProgress?.({progress:lastProgress,message:`Transcribing ${files.length} audio chunks`});
  for(let index=0;index<files.length;index++){
    const chunk=files[index];
    if(signal?.aborted) throw signal.reason || new Error('Transcription cancelled');
    const audio=await fs.promises.readFile(chunk.path);
    results.push(await transcribeAudioChunk(audio,chunk.offset,duration,'audio/mpeg',path.basename(chunk.path),signal,chunk.duration));
    const progress=getChunkedTranscriptionProgress(index+1,files.length);
    if(progress>lastProgress){
      lastProgress=progress;
      await onProgress?.({
        progress,
        message:`Transcribed audio chunk ${index+1} of ${files.length}`
      });
    }
  }
  await onProgress?.({progress:98,message:'Combining transcript results'});
  return combineChunkResults(results,duration);
}
export async function transcribeYouTubeAudioStream(audioUrl,signal,onProgress,totalDuration){
  requireProviderKeys();
  const controller=new AbortController();
  const cancel=()=>controller.abort(signal.reason||new Error('YouTube transcription cancelled'));
  signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted) cancel();
  const provider=getTranscriptionProvider();
  const chunkSeconds=getChunkSeconds();
  const overlapSeconds=provider==='sarvam'?0:DEEPGRAM_CHUNK_OVERLAP_SECONDS;
  let requestFailure=null;
  try{
    const rawResults=[];
    let completedChunks=0;
    let scheduledChunks=0;
    let completedAudioSeconds=0;
    let duration=0;
    let lastReportedProgress=0;
    const reportProgress=async update=>{
      lastReportedProgress=Math.max(lastReportedProgress,update.progress);
      await onProgress?.({...update,progress:lastReportedProgress});
    };
    await reportProgress({progress:20,message:'Streaming YouTube audio'});
    await forEachConcurrent(
      streamPcmChunks(audioUrl,controller.signal,chunkSeconds,overlapSeconds,totalDuration),
      YOUTUBE_TRANSCRIPTION_CONCURRENCY,
      async chunk=>{
        if(chunk.type==='progress') return chunk;
        if(controller.signal.aborted) throw controller.signal.reason||new Error('YouTube transcription cancelled');
        const {pcm,offset,uniqueStart}=chunk;
        const chunkDuration=pcm.length/PCM_BYTES_PER_SECOND;
        duration=Math.max(duration,offset+chunkDuration);
        const chunkIndex=scheduledChunks++;
        const result=await transcribeAudioChunk(
          pcmToWav(pcm),
          offset,
          offset+chunkDuration,
          'audio/wav',
          `youtube-audio-${chunkIndex}.wav`,
          controller.signal,
          chunkDuration
        );
        return {
          type:'transcription',
          chunkIndex,
          chunk:{
            offset,
            uniqueStart,
            duration:chunkDuration,
            uniqueDuration:Number.isFinite(totalDuration)
              ? Math.max(0,Math.min(chunkDuration,totalDuration-uniqueStart))
              : chunkDuration
          },
          result
        };
      },
      async processed=>{
        if(processed.type==='progress'){
          await reportProgress(processed);
          return;
        }
        rawResults[processed.chunkIndex]={chunk:processed.chunk,result:processed.result};
        completedChunks++;
        completedAudioSeconds+=Number.isFinite(totalDuration)
          ? processed.chunk.uniqueDuration
          : processed.chunk.duration;
        await reportProgress({
          progress:getYouTubeTranscriptionProgress(
            Number.isFinite(totalDuration)?completedAudioSeconds:completedChunks*120,
            totalDuration
          ),
          message:`Transcribed ${completedChunks} audio segments`
        });
      },
      error=>{
        if(!requestFailure) requestFailure=error;
        controller.abort(error);
      }
    );
    if(!rawResults.length) throw new Error('No audio could be read from the YouTube link');
    await reportProgress({progress:98,message:'Combining transcript results'});

    const results=[];
    let previousOverlapSegments=[];
    let nextSpeakerId=0;
    let previousDeepgramTranscript='';
    let previousSarvamTranscript='';
    for(const {chunk,result} of rawResults){
      const {offset,uniqueStart,duration:chunkDuration}=chunk;
      const end=offset+chunkDuration;
      if(result.deepgram){
        const currentDeepgramTranscript=result.deepgram.transcript;
        const reconciled=reconcileChunkSpeakerIds(
          previousOverlapSegments,
          result.deepgram.segments,
          offset,
          uniqueStart,
          nextSpeakerId
        );
        nextSpeakerId=reconciled.nextSpeakerId;
        previousOverlapSegments=reconciled.segments.filter(segment=>segment.end>end-overlapSeconds);
        const hasWordTimings=reconciled.segments.some(segment=>segment.timingType==='word');
        result.deepgram.segments=reconciled.segments.filter(segment=>segment.start>=uniqueStart);
        if(hasWordTimings){
          result.deepgram.transcript=result.deepgram.segments.map(segment=>segment.text).join(' ');
        }else if(overlapSeconds){
          result.deepgram.transcript=removeTranscriptOverlap(previousDeepgramTranscript,currentDeepgramTranscript);
        }
        previousDeepgramTranscript=currentDeepgramTranscript;
      }
      if(result.sarvam&&overlapSeconds){
        const currentSarvamTranscript=result.sarvam.transcript;
        const hasPhraseTimings=result.sarvam.segments.some(segment=>segment.timingType==='phrase');
        result.sarvam.segments=result.sarvam.segments.filter(segment=>segment.start>=uniqueStart);
        result.sarvam.transcript=hasPhraseTimings
          ? result.sarvam.segments.map(segment=>segment.text).join(' ')
          : removeTranscriptOverlap(previousSarvamTranscript,currentSarvamTranscript);
        previousSarvamTranscript=currentSarvamTranscript;
      }
      results.push(result);
    }
    return combineChunkResults(results,duration);
  }catch(error){
    const failure=requestFailure||controller.signal.reason||error;
    controller.abort(failure);
    throw failure;
  }finally{
    signal?.removeEventListener('abort',cancel);
  }
}
