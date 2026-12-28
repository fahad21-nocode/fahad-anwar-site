{
// ---- The rules. No AI: every match is a word found in the person's own post. ----
const CITY = /\b(india|bharat|mumbai|bombay|thane|pune|bengaluru|bangalore|hyderabad|chennai|new delhi|delhi|ncr|gurgaon|gurugram|noida|kolkata|ahmedabad|gandhinagar|surat|vadodara|jaipur|kochi|cochin|kerala|trivandrum|thiruvananthapuram|coimbatore|indore|bhopal|nagpur|nashik|goa|chandigarh|mohali|lucknow|bhubaneswar|visakhapatnam|vizag|mysore|mysuru|dehradun|uttarakhand|karnataka|maharashtra|telangana|tamil nadu|gujarat|rajasthan|punjab|odisha|west bengal|uttar pradesh|madhya pradesh|andhra pradesh|haryana|assam|bihar)\b/i;
const NOT_INDIA = /\b(indiana|usa|united states|pakistan|bangladesh|nepal|sri lanka)\b/i;
const plain = h => h.replace(/<p>/gi, '\n').replace(/<a [^>]*href="([^"]*)"[^>]*>.*?<\/a>/gi, '$1').replace(/<[^>]+>/g, '')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
// People post in a set format: "Location: ... Remote: ... Willing to relocate: ..."
const LABEL = /(?:^|[\n|•*·-]|\s)\s*(location|remote|willing to relocate|relocation|relocate|technologies|technology|tech stack|tech|stack|skills|r[ée]sum[ée]\s*\/?\s*(?:cv)?|cv|e-?mail|linkedin|github|website|portfolio)\s*[:：]/gi;
function fields(t) {
  const hits = [...t.matchAll(LABEL)], f = {};
  hits.forEach((m, i) => {
    const k = m[1].toLowerCase(), key = /reloc/.test(k) ? 'move' : k === 'location' ? 'place' : k === 'remote' ? 'remote' : '';
    if (key && f[key] === undefined) f[key] = t.slice(m.index + m[0].length, i + 1 < hits.length ? hits[i + 1].index : t.length).split('\n')[0].trim().slice(0, 140);
  });
  return f;
}
const rx = w => new RegExp('(?<![A-Za-z0-9])' + w.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+') + '(?![A-Za-z0-9+#])', w.trim().length <= 2 ? 'g' : 'gi');
const words = s => s.split(',').map(w => w.trim()).filter(Boolean);
const found = (t, list) => [...new Set(words(list).map(w => (t.match(rx(w)) || [])[0]).filter(Boolean).map(w => w.replace(/\s+/g, ' ')))]; // as the person wrote it
function years(t) {
  const n = [...t.matchAll(/(\d{1,2})(?:\.\d)?\s*\+?\s*(?:-|–|to)?\s*(?:\d{1,2}\s*\+?\s*)?(?:years?|yrs?|yoe|y\.?o\.?e)\b/gi)].map(m => +m[1]).filter(x => x > 0 && x < 41);
  return n.length ? Math.max(...n) : null;
}
// Could they work at the office? Uses only what they said about where they live and moving.
const ABROAD = /\b(visa|abroad|outside india|international\w*|uae|dubai|uk|eu|europe|eur|us|usa|canada|germany|singapore|australia|japan|netherlands|ireland)\b/i;
function office(f, city) {
  const mv = (f.move || '').toLowerCase(), here = new RegExp('\\b(' + city + ')\\b', 'i');
  if (here.test(f.place || '')) return 'here';
  if (/yes\W+(or\W+)?no\b/.test(mv)) return 'ask';                            // form left blank: "[yes or no]"
  if (/^\W*no(t|ne)?\b/.test(mv)) return 'no';
  if (/^\W*(yes|yep|sure|open|willing|happy|within|anywhere)/.test(mv)) {
    if (/\b(india|anywhere)\b/.test(mv.replace(/outside india/g, '')) || here.test(mv)) return 'move';
    return ABROAD.test(mv) || CITY.test(mv) ? 'ask' : 'move';                  // named other places, so check Mumbai works
  }
  return 'ask';
}
function match(posts, role, floor = role.must.length - 1) {
  const seen = new Set(), n = { read: posts.filter(p => !p.mine).length, india: 0, office: 0, fit: 0 }, out = [];
  for (const p of [...posts].sort((a, b) => b.at < a.at ? -1 : 1)) {
    if (seen.has(p.who)) continue; seen.add(p.who);                       // same person twice: keep the newest post
    const t = p.text, f = fields(t), at = f.place || t.split('\n')[0].slice(0, 140);
    if (!p.mine && (!CITY.test(at) || NOT_INDIA.test(at))) continue; if (!p.mine) n.india++;
    const can = office({ ...f, place: at }, role.city); if (can === 'no' && !p.mine) continue; if (!p.mine) n.office++;
    const must = role.must.map(m => ({ name: m.name, hit: found(t, m.any) })), got = must.filter(m => m.hit.length).length;
    const plus = found(t, role.plus), y = years(t);
    if (got < floor && !p.mine) continue; n.fit++;
    out.push({ ...p, place: at.replace(/\s+/g, ' ').replace(/https?:\S+/g, '').slice(0, 60), can, must, got, plus, years: y, yearsOk: y === null ? null : y >= role.years,
      contract: /\b(contract|freelance|part[- ]time)\b/i.test(t) && !/\bfull[- ]time\b/i.test(t) });
  }
  const w = { here: 2, move: 1, ask: 0, no: 0 }, yr = p => p.yearsOk ? 2 : p.yearsOk === null ? 1 : 0;   // enough years, then not said, then too few
  out.sort((a, b) => b.got - a.got || yr(b) - yr(a) || w[b.can] - w[a.can] || b.plus.length - a.plus.length || (b.at < a.at ? -1 : 1));
  return { n, out };
}

const ROLES = [
{ id:'frontend', name:'Lead Frontend Engineer (Mobile & Web)', from:"Must-haves come from a real advert for this role.", years:7, city:'mumbai|navi mumbai|thane',
  must:[{name:'React Native or similar',any:'react native, expo, flutter'},{name:'React with JavaScript or TypeScript',any:'react, react.js, reactjs, next.js, nextjs, typescript, javascript'},{name:'Android or iOS',any:'android, kotlin, swift, swiftui, ios'},{name:'App releases or CI/CD',any:'play store, app store, fastlane, ci/cd, github actions, crashlytics, firebase'}],
  plus:'fintech, payments, lending, banking, upi, kyc, codepush, design system, performance, security', find:'react native', find2:'frontend lead',
  ask:[['Tell me about the biggest app you have owned in production.','Users, crash-free rate, what they owned themselves'],['Walk me through a crash you fixed from start to finish.','How they found the cause, what changed afterwards'],['How do you keep customer data safe in a money app?','Token storage, certificate pinning, security test fixes'],['How do you get a release out safely?','Staged rollout, version control, a way back'],['What would make you move for this role?','Pay, notice period, Mumbai on site']] },
{ id:'sde3', name:'Senior Software Engineer (SDE 3)', from:'Must-haves are a first guess from the job title. Agree them with the hiring manager.', years:5, city:'mumbai|navi mumbai|thane',
  must:[{name:'Backend language',any:'java, golang, Go, python, node.js, nodejs, kotlin, c#, .net'},{name:'APIs or services',any:'api, apis, rest, microservices, grpc, graphql, fastapi, spring boot, django, distributed systems'},{name:'SQL database',any:'postgresql, postgres, mysql, sql'},{name:'Cloud',any:'aws, gcp, azure, kubernetes, docker'}],
  plus:'fintech, payments, lending, banking, upi, nbfc, kafka, redis', find:'backend engineer', find2:'SDE 3',
  ask:[['What is the busiest service you have run?','Load, what broke, what they changed'],['Tell me about a slow query you fixed.','How they found it, before and after'],['Have you worked with money moving between systems?','Retries, double payments, reconciling'],['When were you last on call, and what happened?','Ownership, calm, follow-up'],['What would make you move for this role?','Pay, notice period, Mumbai on site']] },
{ id:'devops', name:'Lead DevOps Engineer', from:'Must-haves are a first guess from the job title. Agree them with the hiring manager.', years:7, city:'mumbai|navi mumbai|thane',
  must:[{name:'Cloud',any:'aws, gcp, azure, google cloud'},{name:'Containers',any:'kubernetes, k8s, docker, ecs, eks, helm'},{name:'Infrastructure as code',any:'terraform, ansible, cloudformation, pulumi, cdk'},{name:'CI/CD or monitoring',any:'ci/cd, jenkins, github actions, gitlab, argocd, prometheus, grafana, datadog, opentelemetry'}],
  plus:'fintech, payments, banking, security, compliance, sre, cost', find:'devops', find2:'site reliability engineer',
  ask:[['What have you moved to infrastructure as code?','Size, tools, who relied on it'],['Tell me about the worst outage you handled.','Their part, how long, what changed'],['How do you keep cloud costs down?','A real number they saved'],['What would you check first in a lender’s setup?','Access, backups, audit logs'],['What would make you move for this role?','Pay, notice period, Mumbai on site']] },
{ id:'ds', name:'Senior Data Scientist', from:'Must-haves are a first guess from the job title. Agree them with the hiring manager.', years:4, city:'mumbai|navi mumbai|thane',
  must:[{name:'Python',any:'python'},{name:'Machine learning',any:'machine learning, ml, scikit-learn, sklearn, xgboost, pytorch, tensorflow, lightgbm'},{name:'SQL or data tools',any:'sql, postgresql, postgres, spark, pyspark, bigquery, snowflake, databricks, airflow'},{name:'Modelling or statistics',any:'data science, data scientist, statistics, forecasting, classification, regression, experimentation, a/b, nlp, model, models'}],
  plus:'credit, risk, fraud, underwriting, fintech, lending, banking, collections', find:'data scientist', find2:'credit risk model',
  ask:[['Which model of yours is live today?','Who uses it, how they check it'],['How would you tell if a credit model is going wrong?','Drift, early defaults, comparing groups'],['Tell me about a model you decided not to ship.','Judgement, honesty'],['How do you explain a declined loan?','Plain reasons a customer can follow'],['What would make you move for this role?','Pay, notice period, Mumbai on site']] },
{ id:'hds', name:'Head of Data Science', from:'Must-haves are a first guess from the job title. Agree them with the hiring manager.', years:8, city:'mumbai|navi mumbai|thane',
  must:[{name:'Machine learning',any:'machine learning, ml, deep learning, data science, data scientist, pytorch, tensorflow, llm, nlp'},{name:'Python or SQL',any:'python, sql'},{name:'Has led people or a function',any:'led, lead, head, manager, managed, director, principal, founder, co-founder, mentored'}],
  plus:'credit, risk, fraud, underwriting, fintech, lending, banking', find:'head of data science', find2:'data science manager',
  ask:[['Who have you hired, and how did they do?','Names of roles, what they learned'],['Which decision at a company changed because of your team?','A before and after'],['How would you spend your first 90 days here?','Listens first, one early win'],['Where should a lender not use a model?','Judgement on fairness and rules'],['What would make you move for this role?','Pay, notice period, Mumbai on site']] },
{ id:'qa', name:'QA Engineer (Automation)', from:'Must-haves are a first guess from the job title. Agree them with the hiring manager.', years:3, city:'mumbai|navi mumbai|thane',
  must:[{name:'Testing is their job',any:'qa, sdet, quality assurance, test automation, automation testing, test engineer, quality engineer'},{name:'Automation tool',any:'selenium, playwright, cypress, appium, webdriverio, pytest, testng, puppeteer'},{name:'API testing or CI',any:'postman, rest assured, api testing, ci/cd, jenkins, github actions'}],
  plus:'fintech, payments, banking, mobile, performance, security', find:'qa automation', find2:'SDET',
  ask:[['Which bug are you proudest of catching?','How they found it, what it would have cost'],['What do you leave out of automated tests?','Judgement'],['How do you test a payment?','Failures, timeouts, paying twice'],['How long does your test run take?','A real number and how they cut it'],['What would make you move for this role?','Pay, notice period, Mumbai on site']] }
];

// Made-up people, in the same format real posts use. They run through the same rules.
const SAMPLE = [
['Asha Menon','2026-12-18',`Location: Mumbai, India
Remote: Yes
Willing to relocate: No
Technologies: React Native, React, TypeScript, Kotlin, Swift, Firebase, Fastlane
Email: asha@example.com

Mobile engineer, 9 years. Led the app team at a payments company: 2 million users, 99.8% crash-free. I own releases on the Play Store and App Store. Looking for a full-time lead role.`],
['Rohan Kulkarni','2026-12-16',`Location: Pune, India
Remote: Yes
Willing to relocate: Yes, within India
Technologies: Flutter, React, JavaScript, Android, CI/CD
Email: rohan@example.com

7 years building shopping and banking apps. Took our release time from two weeks to two days. Notice period 30 days.`],
['Leela Dsouza','2026-12-15',`Location: Bengaluru, India
Remote: Yes
Willing to relocate: Yes (Bengaluru, Hyderabad)
Technologies: React, Next.js, TypeScript, React Native, GitHub Actions
Email: leela@example.com

Frontend developer, 5 years. Built the design system for a lending startup.`],
['Imran Sheikh','2026-12-14',`Location: Thane, India
Willing to relocate: No
Technologies: Java, Spring Boot, Kafka, PostgreSQL, AWS, Docker
Email: imran@example.com

Backend engineer, 8 years, the last four on UPI payments. I run what I build, including on call. Full-time only.`],
['Neha Bansal','2026-12-13',`Location: Delhi, India
Remote: Yes
Willing to relocate: Yes, anywhere in India
Technologies: Python, FastAPI, Go, MySQL, Redis, GCP
Email: neha@example.com

6 years on backend services for an NBFC. Rebuilt loan repayments so nobody gets charged twice.`],
['Vikram Rao','2026-12-12',`Location: Hyderabad, India
Remote: Yes
Willing to relocate: No (remote only)
Technologies: Node.js, PostgreSQL, AWS, Kubernetes
Email: vikram@example.com

Backend engineer, 10 years.`],
['Farah Siddiqui','2026-12-11',`Location: Navi Mumbai, India
Willing to relocate: Yes
Technologies: AWS, Kubernetes, Terraform, Jenkins, Prometheus, Grafana
Email: farah@example.com

DevOps lead, 9 years, three of them in banking. Cut our cloud cost by a third.`],
['Karthik Iyer','2026-12-10',`Location: Chennai, India
Remote: Yes
Willing to relocate: [yes or no]
Technologies: Azure, Docker, Ansible, GitLab
Email: karthik@example.com

Site reliability engineer, 6 years. Open to contract work.`],
['Priyanka Joshi','2026-12-09',`Location: Mumbai, India
Willing to relocate: No
Technologies: Python, SQL, XGBoost, scikit-learn, Airflow
Email: priyanka@example.com

Data scientist, 6 years. Built credit risk models for small personal loans and led a team of three for the last two. Looking for full-time work.`],
['Sameer Gupta','2026-12-08',`Location: Kolkata, India
Willing to relocate: Yes
Technologies: Python, PyTorch, Spark, BigQuery
Email: sameer@example.com

Machine learning engineer, 11 years. Head of data science at an insurance startup until October. Fraud and forecasting models.`],
['Divya Nair','2026-12-07',`Location: Kochi, India
Willing to relocate: Yes, within India
Technologies: Selenium, Playwright, Appium, Postman, Jenkins
Email: divya@example.com

SDET, 5 years, mobile and payments testing. Cut a six-hour test run to 40 minutes.`],
['Arjun Patil','2026-12-05',`Location: Nagpur, India
Willing to relocate: Yes
Technologies: Cypress, JavaScript, GitHub Actions
Email: arjun@example.com

QA engineer, 2 years. Quick learner, looking for my second job.`],
['Rohan Kulkarni','2026-12-02',`Location: Pune, India
Willing to relocate: Yes
Technologies: Flutter, Android
Email: rohan@example.com

Posting early this month. Newer version to follow.`],
['Tom Becker','2026-12-02',`Location: Berlin, Germany
Remote: Yes
Willing to relocate: No
Technologies: React, TypeScript
Email: tom@example.com

Frontend developer, 6 years.`]
].map(([who, d, text], i) => ({ id: 's' + i, who, at: d + 'T09:00:00Z', text, sample: true }));

const $=i=>document.getElementById(i),el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k.filter(x=>x!==null&&x!==''));return e};
const save=(k,v)=>{try{localStorage.setItem('cf-'+k,JSON.stringify(v))}catch{}},load=(k,d)=>{try{return JSON.parse(localStorage.getItem('cf-'+k))??d}catch{return d}};
const first=ROLES.map(r=>JSON.parse(JSON.stringify(r)));
let role=ROLES[0],posts=SAMPLE,live=false,open=null,limit=12,showContact=false,fresh=new Set(),res,floor=null;
let marks=load('marks',{}),mine=load('mine',[]);
const STEPS=['New','Message sent','Replied','Call booked','Not for this role'],OFFICE={here:'Already in Mumbai',move:'Says they’d move',ask:'Ask about Mumbai'};
const say=t=>$('stat').textContent=t,day=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const HIDE=/[\w.+-]+\s*(?:@|\(at\)|\[at\]|\sat\s)\s*[\w-]+(?:\s*(?:\.|\(dot\)|\[dot\]|\sdot\s)\s*[a-z]{2,})+|(?:https?:\/\/|www\.)\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|dev|io|me|in|app|net|org|co|ai|page|xyz|tech|design)\b(?:\/\S*)?|\+?\d[\d ()-]{8,}\d/gi;
const mask=t=>showContact?t:t.replace(HIDE,'[hidden]');
const label=p=>p.mine||p.sample?p.who:showContact?p.who:p.who.slice(0,2)+'•••';

function drawRole(){
 $('must').replaceChildren(...role.must.map(m=>el('li',{},el('b',{textContent:m.name}),el('span',{className:'s',textContent:words(m.any).slice(0,5).join(', ')+(words(m.any).length>5?' and more':'')}))));
 $('from').textContent=`${role.from} Wants ${role.years}+ years. In person in Mumbai.`;
 const inp=(l,v,f)=>{const i=el('input',{value:v});i.onchange=()=>{f(i.value);drawRole();run()};return el('label',{},l,i)};
 $('edit').replaceChildren(...role.must.map(m=>inp(m.name+': any of these words counts',m.any,v=>m.any=v)),inp('Nice to have',role.plus,v=>role.plus=v),inp('Years of experience',role.years,v=>role.years=+v||0),
  el('button',{textContent:'Put the rules back',type:'button',onclick:()=>{Object.assign(role,JSON.parse(JSON.stringify(first.find(r=>r.id===role.id))));drawRole();run()}}));
 const n=role.must.length;$('floor').replaceChildren(...[[n,`all ${n} must-haves`],[n-1,`at least ${n-1} of ${n}`],[Math.ceil(n/2),`at least ${Math.ceil(n/2)} of ${n}`]].filter((x,i,a)=>a.findIndex(y=>y[0]===x[0])===i).map(([v,t])=>el('option',{value:v,textContent:t,selected:v===(floor??n-1)})));
 const q=encodeURIComponent,w=role.find,w2=role.find2,li=(b,k)=>`https://www.linkedin.com/search/results/${b}/?keywords=${q(k)}`,g=s=>'https://www.google.com/search?q='+q(s);
 $('links').replaceChildren(...[
  ['Posts this week: “open to work”',li('content',`"open to work" "${w}" Mumbai`)+'&datePosted=%22past-week%22&sortBy=%22date_posted%22','People who’ve just said it, newest first'],
  ['Posts this month: “immediate joiner”',li('content',`"immediate joiner" "${w}"`)+'&datePosted=%22past-month%22&sortBy=%22date_posted%22','They can start soon, no long notice period'],
  ['Posts this month: “laid off”',li('content',`"laid off" "${w}" India`)+'&datePosted=%22past-month%22&sortBy=%22date_posted%22','Good people who didn’t choose to leave'],
  ['Profiles in and around Mumbai',li('people',`"open to work" "${w2}" Mumbai`),'Their headline says they’re looking'],
  ['The same search on Google',g(`site:linkedin.com/in "open to work" "${w}" (Mumbai OR Pune OR Thane)`),'Useful when LinkedIn limits your searches']
 ].map(([t,u,d])=>el('li',{},el('a',{href:u,target:'_blank',rel:'noopener noreferrer',textContent:t}),el('span',{className:'s',textContent:d}))));
 $('ask').replaceChildren(...role.ask.map(([a,b])=>el('li',{},el('b',{textContent:a}),el('span',{className:'s',textContent:'Listen for: '+b}))));
}
function run(){
 res=match([...posts,...mine.filter(m=>m.role===role.id)],role,floor??role.must.length-1);
 const n=res.n,b=[['Posts read',n.read],['People in India',n.india],['Could work in Mumbai',n.office],['Match the role',n.fit]];
 $('bars').replaceChildren(...b.map(([t,v])=>el('div',{},t,el('span',{},el('i',{style:`width:calc((100% - 4em)*${v/Math.max(1,n.read)})`}),String(v)))));
 list();
}
function list(){
 const f=$('only').value,a=res.out.filter(p=>!f||(f==='new'?fresh.has(p.id):f==='mumbai'?p.can==='here':marks[p.id]));
 $('tb').replaceChildren();if(!a.length)$('tb').append(el('tr',{},el('td',{colSpan:5,textContent:f?'Nobody here yet. Change the filter above.':'Nobody matched all of that. Try fewer must-haves, or use the LinkedIn searches below.'})));
 for(const p of a.slice(0,limit)){
  const on=open===p.id,b=el('button',{className:'who',textContent:label(p)});b.setAttribute('aria-expanded',on);b.onclick=()=>{open=on?null:p.id;list()};
  const s=el('select',{ariaLabel:'Where you are with '+label(p)},...STEPS.map(t=>el('option',{textContent:t,selected:marks[p.id]===t})));s.onchange=()=>{s.value==='New'?delete marks[p.id]:marks[p.id]=s.value;save('marks',marks)};
  $('tb').append(el('tr',{className:on?'on':''},el('td',{},b,fresh.has(p.id)?el('span',{className:'tag',textContent:'New'}):'',el('div',{className:'s',textContent:(p.mine?'Added from LinkedIn ':'Posted ')+day(p.at)})),
   el('td',{},p.place||'Not said',el('div',{className:p.can==='ask'?'n':'y',textContent:OFFICE[p.can==='no'?'ask':p.can]})),
   el('td',{},p.years===null?'Not said':p.years+(p.years===1?' year':' years'),p.yearsOk===false?el('div',{className:'n',textContent:`Under ${role.years}`}):''),
   el('td',{},el('b',{textContent:`${p.got} of ${role.must.length}`}),el('div',{className:'s',textContent:[...new Set(p.must.flatMap(m=>m.hit.slice(0,2)))].join(', ')}),p.plus.length?el('div',{className:'s',textContent:'Also: '+p.plus.slice(0,4).join(', ')}):''),
   el('td',{},s)));
  if(on)$('tb').append(el('tr',{className:'more on'},el('td',{colSpan:5},detail(p))));
 }
 $('moreb').hidden=a.length<=limit;$('moreb').textContent=`Show more (${a.length-limit} left)`;
}
function detail(p){
 const t=mask(p.text),hit=[...new Set([...p.must.flatMap(m=>m.hit),...p.plus])].sort((a,b)=>b.length-a.length),box=el('div',{className:'post',tabIndex:0});
 const spans=hit.flatMap(w=>[...t.matchAll(rx(w))].map(m=>[m.index,m.index+m[0].length])).sort((a,b)=>a[0]-b[0]||b[1]-a[1]);let at=0;
 for(const [a,b] of spans){if(a<at)continue;box.append(t.slice(at,a),el('mark',{textContent:t.slice(a,b)}));at=b}box.append(t.slice(at));
 const src=p.sample?null:p.mine?(/^https?:/.test(p.link||'')?p.link:null):'https://news.ycombinator.com/item?id='+p.id;
 const why=el('ul',{className:'why'},...p.must.map(m=>el('li',{},el('b',{className:m.hit.length?'y':'n',textContent:m.hit.length?'✓ ':'Ask: '}),m.name+(m.hit.length?' ('+m.hit.slice(0,3).join(', ')+')':''))),p.contract?el('li',{className:'n',textContent:'Mentions contract or part-time work. Check they want full time.'}):'');
 const who=p.mine||p.sample?p.who.split(' ')[0]:p.who,top=p.must.filter(m=>m.hit.length).map(m=>m.hit[0]).slice(0,2).join(' and ');
 const msg=`Hi ${showContact||p.sample||p.mine?who:'there'},\n\nI saw your ${p.mine?'LinkedIn profile':'post'} saying you're looking for work. We're hiring a ${role.name} in Mumbai${top?`, and your ${top} experience is a close match`:''}.\n\n[One line about your team.] The role is in person. ${p.can==='here'?"You're already in Mumbai, so that should be easy.":p.can==='move'?'You said you could move, so I wanted to ask.':'Would Mumbai work for you?'}\n\nIf you're interested, send me two or three times for a 20-minute call. If not, a quick no is fine too.\n\n[Your name]\n[Your company]`;
 const d=new Date();for(let k=0;k<3;){d.setDate(d.getDate()+1);if(d.getDay()%6)k++}
 const fol=`Hi ${showContact||p.sample||p.mine?who:'there'},\n\nJust checking you saw my note about the ${role.name} role in Mumbai. Happy to send the pay range and the full advert first if that helps.\n\n[Your name]`;
 const copy=(l,v,r)=>{const a=el('textarea',{value:v,rows:r,ariaLabel:l}),b=el('button',{textContent:'Copy'});b.onclick=()=>navigator.clipboard.writeText(a.value).then(()=>b.textContent='Copied',()=>{a.select();b.textContent='Press Ctrl and C'});return el('div',{style:'margin-bottom:14px'},el('h3',{textContent:l}),a,el('div',{style:'margin-top:8px'},b))};
 return el('div',{className:'two'},el('div',{},el('h3',{textContent:'Why they’re here'}),why,el('h3',{textContent:'What they wrote'}),box,src?el('p',{style:'margin-top:10px'},el('a',{href:src,target:'_blank',rel:'noopener noreferrer',textContent:p.mine?'Open their profile':'Open the original post'})):''),
  el('div',{},copy('First message',msg,16),copy(`If they don’t reply by ${d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}`,fol,8)));
}
const API='https://hn.algolia.com/api/v1/';
async function get(u){const c=new AbortController(),t=setTimeout(()=>c.abort(),25000);try{const r=await fetch(API+u,{signal:c.signal});if(!r.ok)throw 0;return await r.json()}finally{clearTimeout(t)}}
$('find').onclick=async()=>{
 $('find').disabled=true;const t0=performance.now();
 try{
  say('Looking for the newest thread…');
  const th=(await get('search_by_date?tags=story,author_whoishiring&hitsPerPage=12&attributesToRetrieve=title&attributesToHighlight=none')).hits.filter(h=>/wants to be hired/i.test(h.title)).slice(0,+$('back').value);
  if(!th.length)throw 0;const all=[];
  for(const h of th){const m=(h.title.match(/\(([^)]+)\)/)||[])[1]||'latest';say(`Reading the ${m} thread…`);
   for(let pg=0,of=1;pg<of&&pg<3;pg++){const r=await get(`search?tags=comment,story_${h.objectID}&hitsPerPage=1000&page=${pg}&attributesToRetrieve=author,comment_text,created_at,parent_id,story_id&attributesToHighlight=none`);of=r.nbPages;
    for(const c of r.hits)if(String(c.parent_id)===String(c.story_id)&&c.comment_text)all.push({id:c.objectID,who:c.author,at:c.created_at,text:plain(c.comment_text)})}}
  if(!all.length)throw 0;
  const old=new Set(load('seen',[]));fresh=new Set(old.size?all.filter(p=>!old.has(p.id)).map(p=>p.id):[]);save('seen',all.map(p=>p.id));
  posts=all;live=true;open=null;limit=12;run();$('stat').scrollIntoView({block:'start'});
  say(`Read ${all.length} real posts in ${((performance.now()-t0)/1000).toFixed(1)} seconds. ${old.size?fresh.size+' new since your last search.':'Search again tomorrow and new people get a tag.'}`);
 }catch(e){say(`Couldn’t reach the live posts. ${live?'Your last results are still here.':'The made-up people still work.'} Check the internet and try again.`)}
 $('find').disabled=false};
$('sample').onclick=()=>{posts=SAMPLE;live=false;open=null;fresh=new Set();run();say('These people are made up. Press Find people to read real posts.')};
$('role').replaceChildren(...ROLES.map(r=>el('option',{value:r.id,textContent:r.name})));
$('role').onchange=()=>{role=ROLES.find(r=>r.id===$('role').value);open=null;limit=12;floor=null;drawRole();run()};
$('floor').onchange=()=>{floor=+$('floor').value;limit=12;run()};$('only').onchange=()=>{limit=12;list()};$('moreb').onclick=()=>{limit+=12;list()};
$('contact').onclick=()=>{showContact=!showContact;$('contact').textContent=showContact?'Hide contact details':'Show contact details';$('contact').setAttribute('aria-pressed',showContact);list()};
$('csv').onclick=()=>{const c=v=>{v=String(v??'');if(/^[=+\-@\t]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
 const rows=[['Person','Lives in','Mumbai','Years','Must-haves found','Words found','Also mentions','Posted','Status','Link'],...res.out.map(p=>[p.who,p.place,OFFICE[p.can]||'Ask about Mumbai',p.years,`${p.got} of ${role.must.length}`,p.must.flatMap(m=>m.hit).join('; '),p.plus.join('; '),p.at.slice(0,10),marks[p.id]||'New',p.sample?'':p.mine?p.link:'https://news.ycombinator.com/item?id='+p.id])];
 const u=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(c).join(',')).join('\r\n')],{type:'text/csv'}));el('a',{href:u,download:`candidates-${role.id}.csv`}).click();setTimeout(()=>URL.revokeObjectURL(u),5000);say(`Saved ${res.out.length} people to candidates-${role.id}.csv.`)};
$('add').onsubmit=e=>{e.preventDefault();const p={id:'m'+Date.now(),who:$('an').value.trim(),at:new Date().toISOString(),mine:true,role:role.id,link:$('al').value.trim(),text:`Location: ${$('ac').value.trim()||'Not said'}\n${$('at').value.trim()}`};
 mine.push(p);save('mine',mine);e.target.reset();open=p.id;$('only').value='';run();const i=res.out.findIndex(x=>x.id===p.id);if(i>=limit){limit=i+1;list()}say(`Added ${p.who}. They’re number ${i+1} on the list.`);$('stat').scrollIntoView({block:'center'})};
$('clear').onclick=()=>{mine=[];save('mine',mine);open=null;run();say('Cleared the people you added.')};
drawRole();run();say('These people are made up. Press Find people to read real posts.');
}
