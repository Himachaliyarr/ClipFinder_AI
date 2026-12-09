import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock3,
  GraduationCap,
  MapPin,
  Menu,
  MessageCircle,
  Play,
  Sparkles,
  Target,
  Video,
  X,
} from 'lucide-react';

const academy = 'https://academy.vandedigital.com';
const media = 'https://academy.vandedigital.com/wp-content/uploads/2026/09/';

const courses = [
  {
    eyebrow: 'FLAGSHIP',
    title: 'Video Editing',
    description: 'Learn professional editing through practical projects, real workflows, and continuous feedback.',
    meta: '2 Months · Offline',
    image: media + 'video-editing-course.jpg',
    imageAlt: 'Video editing program at Vande Digital Academy',
    href: academy + '/video-editing-course/',
    icon: Video,
  },
  {
    eyebrow: 'ADVANCED',
    title: 'Digital Marketing + AI',
    description: 'Learn content strategy, marketing fundamentals, AI-powered workflows, and digital growth concepts.',
    meta: '2 Months · Jodhpur',
    image: media + 'digital-marketing-course.jpg',
    imageAlt: 'Digital Marketing and AI course',
    href: academy + '/digital-marketing-simplified/',
    icon: Sparkles,
  },
  {
    eyebrow: 'ADS SPECIALIST',
    title: 'AI-Powered Performance Marketing Mastery',
    description: '60-Day flagship program covering Meta and Google Ads, copywriting, analytics, and AI creative workflows. No theory block runs longer than 7 minutes.',
    meta: '60 Days · Offline',
    image: media + 'meta-ads-course.jpg',
    imageAlt: 'Performance marketing training',
    href: academy + '/performancemarketing/',
    icon: Target,
  },
  {
    eyebrow: '7-DAY BOOTCAMP',
    title: 'AI Content Creation Bootcamp',
    description: 'Sit in a room, learn from a mentor, and build real content, graphics, reels, and ad campaigns with AI. Walk out on Day 7 with a complete portfolio.',
    meta: '7 Days · Offline',
    image: 'https://academy.vandedigital.com/wp-content/uploads/2026/08/pexels-photo-8386440-scaled.avif',
    imageAlt: 'AI content creation bootcamp',
    href: academy + '/ai-bootcamp/',
    icon: Sparkles,
  },
];

const studentWork = [
  {
    category: 'SHORT-FORM VIDEO',
    title: 'Kinetic Social Reel Edit',
    image: media + 'Thumbnai_0.jpg.jpeg',
    alt: 'Student social reel edit',
  },
  {
    category: 'MOTION GRAPHICS',
    title: 'Student Showreel',
    image: media + 'Thumbnai_02.jpg.jpeg',
    alt: 'Student brand video and motion graphics work',
  },
  {
    category: 'VIRAL STYLE',
    title: 'Cinematic Cut',
    image: media + 'Thumbnai_03.jpg.jpeg',
    alt: 'Student cinematic video edit',
  },
];

const learningSteps = [
  ['01', 'Learn', 'Understand the core concept and workflow rules.'],
  ['02', 'Apply', 'Immediately execute a practical task using real assets.'],
  ['03', 'Get Feedback', 'Get detailed edits and corrections from mentors.'],
  ['04', 'Improve', 'Rework your output to fix the points raised in review.'],
  ['05', 'Repeat', 'Build confidence, consistency, and standard workflows.'],
];

const faqItems = [
  {
    q: 'Do I need previous editing or coding experience?',
    a: 'No previous experience is required. Programs start from the fundamentals and build toward practical project execution.',
  },
  {
    q: 'Do I need to bring a laptop to the free workshop?',
    a: 'No laptop is required for the introductory workshop. You can experience the classroom and see how the learning process works.',
  },
  {
    q: 'Do you guarantee a job after the course?',
    a: 'We do not promise a guaranteed job or income. The focus is on practical skills, portfolio work, and the ability to handle real workflows.',
  },
];

function Wordmark() {
  return (
    <a className="wordmark" href="#top" aria-label="Vande Digital Academy home">
      <span className="wordmark-main">Vande<span>Digital</span></span>
      <span className="wordmark-sub">ACADEMY</span>
    </a>
  );
}

function ButtonLink({ href, children, variant = 'primary', icon = true, onClick, ...props }) {
  return (
    <a className={'button button-' + variant} href={href} onClick={onClick} {...props}>
      <span>{children}</span>
      {icon && <ArrowRight size={17} aria-hidden="true" />}
    </a>
  );
}

function SectionIntro({ eyebrow, title, description, align = 'left' }) {
  return (
    <div className={'section-intro section-intro-' + align}>
      <p className="eyebrow"><span className="eyebrow-dot" />{eyebrow}</p>
      <h2>{title}</h2>
      {description && <p className="section-description">{description}</p>}
    </div>
  );
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="site-header">
      <div className="header-inner shell">
        <Wordmark />
        <button
          className="menu-toggle"
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav id="primary-navigation" className={'primary-navigation' + (menuOpen ? ' is-open' : '')} aria-label="Main navigation">
          <a href="#top" onClick={closeMenu}>Home</a>
          <a href="#programs" onClick={closeMenu}>Courses</a>
          <a href="#student-work" onClick={closeMenu}>Student Work</a>
          <a href="#method" onClick={closeMenu}>Our Method</a>
          <a href="#campus" onClick={closeMenu}>Contact</a>
          <div className="mobile-nav-actions">
            <ButtonLink href="#workshop" onClick={closeMenu}>Join Free Workshop</ButtonLink>
            <a className="mobile-call-link" href="tel:+917976653204" onClick={closeMenu}>Talk to Advisor</a>
          </div>
        </nav>
        <div className="header-actions">
          <a className="button button-outline button-small" href="tel:+917976653204">Talk to Advisor</a>
          <ButtonLink href="#workshop" variant="yellow" icon={false} className="button button-yellow button-small">Join Free Workshop</ButtonLink>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="hero shell" id="top">
      <div className="hero-copy">
        <p className="hero-badge"><span className="eyebrow-dot" />Offline Practical Training <span className="badge-separator">·</span> Jodhpur</p>
        <h1>Don't Just Learn a Skill.<br /><span>Learn How Real Work Is Done.</span></h1>
        <p className="hero-lede">Practical, execution-based digital skill training in Jodhpur for students who want to build portfolios, handle real projects, and become work-ready.</p>
        <div className="hero-actions">
          <ButtonLink href="#programs" variant="dark">Explore Programs</ButtonLink>
          <ButtonLink href="#workshop" variant="yellow" icon={false}>Join Free Workshop</ButtonLink>
        </div>
        <div className="hero-proofline" aria-label="Academy highlights">
          <span><Check size={15} /> Hands-on Training</span>
          <span><Check size={15} /> Real Workflows</span>
          <span><Check size={15} /> Continuous Feedback</span>
        </div>
      </div>
      <div className="hero-visual">
        <div className="hero-image-frame">
          <img
            src={media + 'website_image_compress-4.png'}
            alt="Student practicing video editing at the Vande Digital Academy studio in Jodhpur"
            fetchPriority="high"
          />
          <div className="floating-note note-feedback">
            <span className="note-icon"><MessageCircle size={18} /></span>
            <span><strong>Mentor Feedback</strong><small>Direct daily review</small></span>
          </div>
          <div className="floating-note note-practice">
            <span className="note-icon note-icon-dark"><Play size={17} /></span>
            <span><strong>Daily Practical Work</strong><small>2 Hours Hands-on Session</small></span>
          </div>
        </div>
        <div className="hero-visual-caption"><span className="caption-line" />Learn through focused practice, every day.</div>
      </div>
    </section>
  );
}

function TrustStrip() {
  const points = [
    ['01', 'Practical Learning Focus'],
    ['02', 'Offline Center in Jodhpur'],
    ['03', 'Portfolio-Focused Outcomes'],
    ['04', 'Continuous Feedback Loop'],
  ];
  return (
    <div className="trust-strip shell" aria-label="Vande Digital Academy learning highlights">
      {points.map(([number, label]) => (
        <div className="trust-item" key={number}>
          <span className="trust-number">{number}</span>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

function Programs() {
  return (
    <section className="section programs-section" id="programs">
      <div className="shell">
        <div className="section-heading-row">
          <SectionIntro
            eyebrow="EXPLORE ACADEMY MODULES"
            title="Choose the Skill You Want to Build."
            description="Focused practical courses built around daily execution and mentor review."
          />
          <a className="text-link desktop-only" href={academy + '/vande-digital-academy-courses/'}>View all programs <ArrowUpRight size={16} /></a>
        </div>
        <div className="course-grid">
          {courses.map((course, index) => {
            const Icon = course.icon;
            return (
              <article className="course-card" key={course.title}>
                <a className="course-image-link" href={course.href} aria-label={'View ' + course.title + ' course'}>
                  <img src={course.image} alt={course.imageAlt} loading="lazy" />
                  <span className="course-index">0{index + 1}</span>
                  <span className="course-icon"><Icon size={18} /></span>
                </a>
                <div className="course-content">
                  <p className="course-eyebrow">{course.eyebrow}</p>
                  <h3><a href={course.href}>{course.title}</a></h3>
                  <p className="course-description">{course.description}</p>
                  <div className="course-footer">
                    <span className="course-meta"><Clock3 size={15} /> {course.meta}</span>
                    <a className="circle-link" href={course.href} aria-label={'Explore ' + course.title}><ArrowUpRight size={18} /></a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SkillGap() {
  const gaps = [
    ['Creative decisions', 'Know where the buttons are, but not why or when to use them to shape a compelling story.'],
    ['Portfolio of real projects', 'Build work you can show to clients or employers, not just a collection of certificates.'],
    ['Client feedback', 'Practice reviews, revisions, creative constraints, and structured deadline execution.'],
  ];
  return (
    <section className="section skill-gap-section">
      <div className="shell skill-gap-layout">
        <div className="skill-gap-copy">
          <SectionIntro
            eyebrow="THE SKILL GAP"
            title="Watching Tutorials Isn't the Same as Being Work-Ready."
            description="Many beginners watch hours of tutorials and learn software panels, yet still struggle when handed a real-world brief."
          />
          <p className="skill-gap-summary">That's the gap Vande Digital Academy is built to solve.</p>
          <a className="text-link" href="#method">See how we teach <ArrowRight size={16} /></a>
        </div>
        <div className="gap-list">
          {gaps.map(([title, text], index) => (
            <article className="gap-card" key={title}>
              <span className="gap-card-number">0{index + 1}</span>
              <div><h3>{title}</h3><p>{text}</p></div>
              <ArrowUpRight className="gap-arrow" size={18} aria-hidden="true" />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Method() {
  return (
    <section className="section method-section" id="method">
      <div className="shell">
        <SectionIntro
          eyebrow="OUR METHODOLOGY"
          title="A Learning System Built Around Execution."
          description="Skills become useful by doing. Learn a concept, apply it, get direct feedback, and improve your work."
          align="center"
        />
        <div className="method-track">
          {learningSteps.map(([number, title, text], index) => (
            <article className="method-step" key={number}>
              <div className="step-topline"><span>{number}</span>{index < learningSteps.length - 1 && <span className="step-connector" />}</div>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <p className="method-equation">Learn <span>→</span> Apply <span>→</span> Get Feedback <span>→</span> Improve <span>→</span> Repeat</p>
      </div>
    </section>
  );
}

function StudentWork() {
  return (
    <section className="section work-section" id="student-work">
      <div className="shell">
        <div className="section-heading-row">
          <SectionIntro
            eyebrow="PORTFOLIOS"
            title={<>Don't Leave With Only a Certificate.<br /><span>Leave With Work You Can Show.</span></>}
            description="Explore projects created by Vande Digital Academy students during their training."
          />
          <a className="text-link desktop-only" href={academy + '/student-work/'}>View full student showcase <ArrowUpRight size={16} /></a>
        </div>
        <div className="work-grid">
          {studentWork.map((item, index) => (
            <a className="work-card" href={academy + '/student-work/'} key={item.title}>
              <div className="work-image">
                <img src={item.image} alt={item.alt} loading="lazy" />
                <span className="work-play" aria-hidden="true"><Play size={19} fill="currentColor" /></span>
                <span className="work-number">0{index + 1}</span>
              </div>
              <div className="work-meta"><span>{item.category}</span><ArrowUpRight size={17} /></div>
              <h3>{item.title}</h3>
            </a>
          ))}
        </div>
        <div className="work-mobile-link"><a className="text-link" href={academy + '/student-work/'}>View full student showcase <ArrowUpRight size={16} /></a></div>
      </div>
    </section>
  );
}

function FeaturedProgram() {
  const outcomes = ['Hands-on Editing Practice', 'Storytelling & Pacing', 'Portfolio-ready Output', 'Revision Loop Experience', 'Certificate of Completion'];
  return (
    <section className="section flagship-section">
      <div className="shell flagship-card">
        <div className="flagship-copy">
          <p className="eyebrow eyebrow-light"><span className="eyebrow-dot" />FLAGSHIP PROGRAM</p>
          <h2>Video Editing<br /><span>Mastery Program</span></h2>
          <p className="flagship-lede">From beginner editing skills to real project workflows. Build editing capabilities that translate to freelance work and team projects.</p>
          <div className="flagship-facts">
            <div><span>Duration</span><strong>2 Months</strong></div>
            <div><span>Schedule</span><strong>2 Hours Daily</strong></div>
            <div><span>Mode</span><strong>Offline · Jodhpur</strong></div>
          </div>
          <div className="flagship-fee"><span>Program fee</span><strong>₹30,000–₹40,000 <small>with After Effects</small></strong></div>
          <div className="flagship-outcomes">
            {outcomes.map((item) => <span key={item}><Check size={15} />{item}</span>)}
          </div>
          <div className="flagship-actions">
            <ButtonLink href={academy + '/video-editing-course/'} variant="yellow">Explore Video Program</ButtonLink>
            <a className="button button-ghost-light" href="#workshop">Join Free Workshop <ArrowRight size={17} /></a>
          </div>
        </div>
        <div className="flagship-visual">
          <img src={media + 'ChatGPT-Image-Sep-2-2026-03_49_15-PM-1.png'} alt="Video editing practice at the Vande Digital Academy studio" loading="lazy" />
          <div className="flagship-image-caption"><span className="caption-play"><Play size={14} fill="currentColor" /></span><span><strong>Practice. Review. Improve.</strong><small>Build work you can show.</small></span></div>
          <span className="flagship-sticker">2 MONTHS<br /><b>OF PRACTICE</b></span>
        </div>
      </div>
    </section>
  );
}

function ToolsSection() {
  const tools = [
    ['Pr', 'Adobe Premiere Pro', 'Professional timeline-based editing for long-form structure and advanced sound sync.', 'Edit professional short and long videos'],
    ['Cc', 'CapCut Desktop', 'A high-speed editor for mobile captions, fast visual cuts, and social video layouts.', 'Create short-form social reels'],
    ['Ma', 'Meta Ads Manager', 'Configure campaigns, audiences, budgets, and creative for Facebook and Instagram.', 'Set up conversion campaigns'],
    ['Wp', 'WordPress & Elementor', 'Build responsive sites and landing page funnels with a visual page builder.', 'Deploy websites under live domains'],
  ];
  return (
    <section className="section tools-section">
      <div className="shell">
        <SectionIntro eyebrow="SKILLS ECOSYSTEM" title="Tools You'll Work With." description="Learn tools used by agencies and independent creators, connected directly to practical outputs." />
        <div className="tools-grid">
          {tools.map(([mark, name, text, result]) => (
            <article className="tool-card" key={name}>
              <span className="tool-mark">{mark}</span>
              <h3>{name}</h3>
              <p>{text}</p>
              <span className="tool-result"><Check size={14} />{result}</span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Outcomes() {
  const outcomes = [
    ['Freelancing', 'Work with creators, local businesses, and agencies. Deliver reels, edits, or pages.'],
    ['Full-Time Jobs', 'Use a portfolio of real work to apply for junior video editor or marketing assistant roles.'],
    ['Client Projects', 'Learn to interpret briefs, communicate budgets, and follow a structured workflow.'],
    ['Vande Digital Team', 'Top-performing students may get a chance to collaborate on internal projects when available.'],
  ];
  return (
    <section className="section outcomes-section">
      <div className="shell">
        <div className="outcomes-header">
          <SectionIntro eyebrow="CAREER GROWTH" title={<>One Skill Can Start Your Career.<br /><span>A Skill Stack Can Expand It.</span></>} description="Start with one core skill, then build capabilities across content, marketing, paid media, and web." />
          <div className="stack-path" aria-label="Vande Digital Academy skill stack">
            {['Video Editing', 'Content & Brand', 'Digital Marketing', 'Paid Media', 'WordPress Funnels'].map((step, i) => <div key={step}><span>0{i + 1}</span>{step}</div>)}
          </div>
        </div>
        <div className="outcome-grid">
          {outcomes.map(([title, text], index) => (
            <article className="outcome-card" key={title}>
              <span className="outcome-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
              <ArrowUpRight size={17} className="outcome-arrow" />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Audience() {
  const profiles = [
    ['College Students', 'Build real skills alongside your studies and become more prepared for work by graduation.'],
    ['Beginners & Freshers', 'Start from the fundamentals and gradually build practical digital skills.'],
    ['Aspiring Freelancers', 'Learn standard workflows, file organization, client communication, and delivery steps.'],
  ];
  return (
    <section className="section audience-section">
      <div className="shell">
        <SectionIntro eyebrow="AUDIENCE PROFILES" title="Is Vande Digital Academy Right for You?" description="You don't need to know everything before joining. You need the willingness to practice consistently." />
        <div className="audience-grid">
          {profiles.map(([title, text], index) => (
            <article className="audience-card" key={title}>
              <span>0{index + 1}</span><h3>{title}</h3><p>{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function LearningCommunity() {
  const points = [
    ['Team-Based Practice', 'Collaborate on creative briefs and brainstorm storyboard directions.'],
    ['Peer Learning & Feedback', 'Review classmates’ timelines and layouts while sharing feedback.'],
    ['Mentor Critique Cycles', 'Discuss editing, colour grading, or ad targeting with active mentors.'],
  ];
  return (
    <section className="section community-section">
      <div className="shell community-card">
        <div className="community-image"><img src={media + 'New_1.png'} alt="Vande Digital Academy student community" loading="lazy" /></div>
        <div className="community-copy">
          <SectionIntro eyebrow="VANDE DIGITAL ACADEMY COMMUNITY" title="You're Not Learning Alone." description="Learn, practice, and improve alongside students building practical digital skills. A skill grows faster when you practice in the right environment." />
          <div className="community-points">{points.map(([title, text]) => <div key={title}><Check size={15} /><p><strong>{title}</strong><span>{text}</span></p></div>)}</div>
        </div>
      </div>
    </section>
  );
}

function LearningPath() {
  const paths = [
    { step: 'EXPLORE', title: 'Free Workshop', duration: '2 Hours', fee: 'Free', bullets: ['Introduction to practical editing', 'Understand industry demand', 'Experience the classroom'], action: 'Join Free Workshop', href: '#workshop', featured: false },
    { step: 'BUILD', title: 'Practical Bootcamp', duration: '7 Days', fee: '₹5,000', compare: '₹15,000', bullets: ['Deeper hands-on practice', 'Build practical project work', 'Experience the workflow'], action: 'Explore Bootcamp', href: academy + '/ai-bootcamp/', featured: true },
    { step: 'MASTER', title: 'Video Editing Mastery', duration: '2 Months', fee: '₹30,000–₹40,000', bullets: ['Professional training', 'Build story timelines', 'Compile a portfolio'], action: 'Explore Full Program', href: academy + '/video-editing-course/', featured: false },
  ];
  return (
    <section className="section path-section">
      <div className="shell">
        <SectionIntro eyebrow="THE PROCESS" title="Start Small. Experience the Learning. Then Decide." description="Try the teaching method before committing to a longer program." />
        <div className="path-grid">
          {paths.map((path) => (
            <article className={'path-card' + (path.featured ? ' path-card-featured' : '')} key={path.title}>
              <p className="path-step">{path.step}</p>
              <h3>{path.title}</h3>
              <div className="path-meta"><span>{path.duration}</span><span>·</span><span>{path.fee === 'Free' ? 'Free' : path.fee}</span></div>
              {path.compare && <p className="path-compare">Current fee shown on site <s>{path.compare}</s></p>}
              {!path.compare && <p className="path-compare">{path.fee === 'Free' ? 'No fee for the introductory session' : 'Fee varies with After Effects'}</p>}
              <ul>{path.bullets.map((bullet) => <li key={bullet}><Check size={14} />{bullet}</li>)}</ul>
              <a className="path-action" href={path.href}>{path.action}<ArrowRight size={16} /></a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Campus() {
  return (
    <section className="section campus-section" id="campus">
      <div className="shell campus-layout">
        <div className="campus-visual">
          <img src={media + 'academyimage-1-scaled.jpeg'} alt="Vande Digital Academy classroom in Jodhpur" loading="lazy" />
          <div className="campus-label"><span className="campus-label-icon"><MapPin size={18} /></span><span><strong>Vande Digital Academy</strong><small>Jodhpur, Rajasthan</small></span></div>
        </div>
        <div className="campus-copy">
          <SectionIntro eyebrow="OUR CENTER" title="Build Digital Skills Without Leaving Jodhpur." description="Get structured, hands-on training in a real learning environment with direct mentor feedback and practical execution." />
          <div className="campus-details">
            <div className="detail-item"><MapPin size={18} /><div><span>Academy Address</span><strong>24, Pal Link Rd, Kamla Nehru Nagar, Shyam Nagar, Jodhpur, Rajasthan</strong></div></div>
            <div className="detail-item"><Clock3 size={18} /><div><span>Operating Hours</span><strong>Monday – Saturday · 9:00 AM – 7:00 PM</strong></div></div>
            <div className="detail-item"><MessageCircle size={18} /><div><span>Contact Support</span><strong><a href="tel:+917976653204">+91 79766 53204</a> <span className="contact-divider">·</span> <a href="tel:+919289031304">+91 92890 31304</a></strong></div></div>
          </div>
          <ButtonLink href="#workshop" variant="dark">Book a Campus Visit</ButtonLink>
        </div>
      </div>
    </section>
  );
}

function Workshop() {
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const message = [
      'Hi Vande Digital Academy,',
      'I would like to book a free 2-hour workshop.',
      'Name: ' + formData.get('name'),
      'Mobile: ' + formData.get('phone'),
      'Interested skill: ' + formData.get('skill'),
    ].join('\n');
    window.open('https://wa.me/917976653204?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
    setSubmitted(true);
    form.reset();
  }

  return (
    <section className="section workshop-section" id="workshop">
      <div className="shell workshop-layout">
        <div className="workshop-copy">
          <p className="eyebrow"><span className="eyebrow-dot" />RESERVE YOUR SEAT</p>
          <h2>Not Sure Which Skill<br /><span>Is Right for You?</span></h2>
          <p className="workshop-lede">Start with a practical 2-hour workshop, understand the skills in demand, and experience how Vande Digital Academy teaches before making a bigger commitment.</p>
          <ul className="workshop-benefits">
            <li><Check size={16} /> Flexible batch options available weekly</li>
            <li><Check size={16} /> Interactive offline session in Jodhpur</li>
            <li><Check size={16} /> No laptop required for the intro workshop</li>
          </ul>
          <div className="workshop-duration"><Clock3 size={17} /><span><strong>2 Hours</strong><small>Free practical session</small></span></div>
        </div>
        <div className="workshop-form-card">
          <div className="form-card-top">
            <div className="form-icon"><GraduationCap size={22} /></div>
            <div><p className="eyebrow">FREE WORKSHOP</p><h3>Book Your Workshop Seat</h3></div>
          </div>
          <p className="form-intro">Share your details and our Jodhpur team will help confirm a suitable workshop slot.</p>
          <form onSubmit={handleSubmit}>
            <label htmlFor="workshop-name">Full name</label>
            <input id="workshop-name" name="name" type="text" autoComplete="name" placeholder="Your full name" required />
            <label htmlFor="workshop-phone">Mobile number</label>
            <div className="phone-field"><span>+91</span><input id="workshop-phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength="10" placeholder="10-digit mobile number" required /></div>
            <label htmlFor="workshop-skill">Interested skill</label>
            <select id="workshop-skill" name="skill" defaultValue="" required>
              <option value="" disabled>Select a course</option>
              <option>Video Editing</option>
              <option>Digital Marketing + AI</option>
              <option>Performance Marketing</option>
              <option>AI Content Creation Bootcamp</option>
              <option>Not sure yet</option>
            </select>
            <button className="button button-dark form-submit" type="submit">Reserve My Workshop Seat <ArrowRight size={17} /></button>
            <p className="form-privacy">WhatsApp opens with a pre-filled request. Review it and press send to contact the academy.</p>
            {submitted && <p className="form-success" role="status">Your workshop request is ready in WhatsApp. Send the message there to confirm your request.</p>}
          </form>
        </div>
      </div>
    </section>
  );
}

function FAQs() {
  return (
    <section className="section faq-section">
      <div className="shell faq-layout">
        <div><SectionIntro eyebrow="COMMON QUESTIONS" title="Good to Know Before You Join." description="Learn more about the training structure, equipment, and career support." /></div>
        <div className="faq-list">
          {faqItems.map((item) => (
            <details className="faq-item" key={item.q}>
              <summary>{item.q}<span className="faq-plus" aria-hidden="true">+</span></summary>
              <p>{item.a}</p>
            </details>
          ))}
          <a className="text-link" href={academy + '/contact-vande-digital-academy/'}>Ask an advisor <ArrowUpRight size={16} /></a>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell footer-main">
        <div className="footer-brand-block">
          <Wordmark />
          <p>Practical digital skill training built around execution, real workflows, and continuous improvement.</p>
          <div className="social-links" aria-label="Social media">
            <a href="https://instagram.com/vandedigital_academy/" aria-label="Instagram"><span>ig</span></a>
            <a href="https://linkedin.com/company/vande-digital-academy/posts/?feedView=all" aria-label="LinkedIn"><span>in</span></a>
            <a href="https://youtube.com/@VandeDigitalAcademy" aria-label="YouTube"><span>yt</span></a>
          </div>
        </div>
        <div className="footer-column"><h3>Programs</h3><a href={academy + '/video-editing-course/'}>Video Editing Mastery</a><a href={academy + '/digital-marketing-simplified/'}>Digital Marketing & AI</a><a href={academy + '/performancemarketing/'}>Performance Marketing</a><a href={academy + '/ai-bootcamp/'}>AI Content Bootcamp</a></div>
        <div className="footer-column"><h3>Academy</h3><a href={academy + '/about-us/'}>About Us</a><a href={academy + '/student-work/'}>Student Work</a><a href={academy + '/blog/'}>Blog & Insights</a><a href={academy + '/contact-vande-digital-academy/'}>Contact Us</a></div>
        <div className="footer-column footer-contact"><h3>Contact & Location</h3><p>Jodhpur, Rajasthan, India</p><a href="mailto:contact@vandedigital.com">contact@vandedigital.com</a><a href="tel:+917976653204">+91 79766 53204</a><a href="#workshop" className="footer-cta">Join Free Workshop <ArrowRight size={15} /></a></div>
      </div>
      <div className="shell footer-bottom"><span>© 2026 Vande Digital Academy. All Rights Reserved.</span><span>Scoped for Jodhpur, Rajasthan.</span><div><a href={academy + '/privacy-policy/'}>Privacy</a><a href={academy + '/terms-conditions/'}>Terms</a><a href={academy + '/refund-cancellation-policy/'}>Refund Policy</a></div></div>
    </footer>
  );
}

export default function App() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header />
      <main id="main">
        <Hero />
        <TrustStrip />
        <Programs />
        <SkillGap />
        <Method />
        <StudentWork />
        <FeaturedProgram />
        <ToolsSection />
        <Outcomes />
        <Audience />
        <LearningCommunity />
        <Campus />
        <LearningPath />
        <Workshop />
        <FAQs />
      </main>
      <Footer />
      <a className="mobile-workshop-cta" href="#workshop"><span>Book Free Workshop</span><ArrowRight size={17} /></a>
    </>
  );
}
