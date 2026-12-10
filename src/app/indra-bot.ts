/**
 * IndraPure AI: an in-browser booking and help assistant.
 * It runs fully on the visitor's device (no server, no API key), so it works on GitHub Pages.
 * It understands common English and Hinglish phrases, takes cold jar bookings step by step,
 * answers frequent questions and opens pages of the site.
 */

export interface BookingDraft {
  mode: 'function' | 'daily';
  name: string;
  phone: string;
  kind: string;      // function type or type of place
  jars: number;
  days: string;      // daily supply only
  date: string;      // yyyy-mm-dd
  time: string;
  address: string;
}

export interface BotHost {
  go(page: string): void;
  sendWhatsApp(message: string, say: (message: string) => void): void;
  prefillBooking(draft: BookingDraft): void;
  today(): string;
  t(en: string, vars?: Record<string, string | number>): string;
}

type Step = 'idle' | 'mode' | 'name' | 'phone' | 'kind' | 'guests' | 'jars' | 'days' | 'date' | 'time' | 'address' | 'confirm';
interface Chip { label: string; value?: string; }

const FUNCTION_TYPES = ['Wedding', 'Birthday party', 'Puja or katha', 'Corporate or office event', 'Shop or showroom opening', 'Get-together', 'Other'];
const PLACE_TYPES = ['Shop or showroom', 'Office', 'Clinic or hospital', 'School or coaching centre', 'Factory or workshop', 'Other'];
const DAY_OPTIONS = ['Monday to Saturday', 'Every day', 'Monday to Friday', 'Only on days I message'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const GLASSES_PER_JAR = 80;

const MAIN_CHIPS: Chip[] = [
  { label: 'Book for a function' }, { label: 'Daily supply for shop/office' },
  { label: 'How many jars do I need?' }, { label: 'Price' }, { label: 'Delivery and pick-up' }, { label: 'Talk to the team' }
];

export class IndraBot {
  private root!: HTMLElement;
  private panel!: HTMLElement;
  private log!: HTMLElement;
  private chipsEl!: HTMLElement;
  private input!: HTMLInputElement;
  private step: Step = 'idle';
  private draft: BookingDraft = this.blank();
  private greeted = false;
  private queue = Promise.resolve();

  constructor(private readonly host: BotHost) {}

  private t(en: string, vars?: Record<string, string | number>): string {
    return this.host.t(en, vars);
  }

  mount(): void {
    this.root = document.createElement('div');
    this.root.className = 'ibot';
    this.root.innerHTML = `
      <button class="ibot-launch" type="button" aria-label="Open IndraPure AI assistant" aria-expanded="false">
        <span class="ibot-ask"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>Ask IndraPure AI</span>
        <span class="ibot-face"><img src="assets/brand/indrapure-ai.svg" alt="" width="64" height="64"><i class="ibot-online" aria-hidden="true"></i></span>
      </button>
      <section class="ibot-panel" role="dialog" aria-label="IndraPure AI assistant" hidden>
        <div class="ibot-head">
          <span class="ibot-avatar-wrap"><img class="ibot-avatar" src="assets/brand/indrapure-ai.svg" alt="" width="42" height="42"><i class="ibot-online" aria-hidden="true"></i></span>
          <div><b>IndraPure AI</b><small>Online · Booking and help assistant</small></div>
          <button class="ibot-x" type="button" aria-label="Close assistant">&times;</button>
        </div>
        <div class="ibot-log" aria-live="polite"></div>
        <div class="ibot-chips"></div>
        <form class="ibot-form" novalidate>
          <input type="text" placeholder="Type a message…" aria-label="Message" autocomplete="off" enterkeyhint="send">
          <button type="submit" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg></button>
        </form>
      </section>`;
    document.body.appendChild(this.root);
    this.panel = this.root.querySelector('.ibot-panel') as HTMLElement;
    this.log = this.root.querySelector('.ibot-log') as HTMLElement;
    this.chipsEl = this.root.querySelector('.ibot-chips') as HTMLElement;
    this.input = this.root.querySelector('.ibot-form input') as HTMLInputElement;

    this.root.querySelector('.ibot-launch')?.addEventListener('click', () => this.toggle());
    this.root.querySelector('.ibot-x')?.addEventListener('click', () => this.toggle(false));
    this.root.querySelector('.ibot-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = '';
      this.userSays(text);
    });
    this.chipsEl.addEventListener('click', (event) => {
      const chip = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!chip) return;
      this.userSays(chip.dataset['value'] ?? '', chip.textContent ?? '');
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !this.panel.hidden) this.toggle(false);
    });
  }

  /** Opens the assistant, optionally starting a booking straight away. */
  open(start?: string): void {
    this.toggle(true);
    if (start === 'function' || start === 'daily') this.startBooking(start);
    else if (start === 'book') this.startBooking();
  }

  private toggle(force?: boolean): void {
    const show = force ?? Boolean(this.panel.hidden);
    this.panel.hidden = !show;
    this.root.classList.toggle('open', show);
    this.root.querySelector('.ibot-launch')?.setAttribute('aria-expanded', String(show));
    if (show && !this.greeted) {
      this.greeted = true;
      this.bot('Namaste! I am IndraPure AI. I can book chilled 20 L water jars for your function, set up a daily supply for your shop or office, or answer your questions.', MAIN_CHIPS);
    }
    if (show) setTimeout(() => this.input.focus(), 60);
  }

  // ---------- chat output ----------
  private renders = new Map<HTMLElement, () => string>();

  /** Re-draw every message and chip in the current language (called when the visitor switches EN/हिं). */
  relabel(): void {
    this.renders.forEach((render, el) => { if (el.isConnected) el.textContent = render(); });
    this.chipsEl.querySelectorAll<HTMLButtonElement>('button[data-en]').forEach((b) => { b.textContent = this.t(b.dataset['en'] ?? ''); });
  }

  private bot(text: string | (() => string), chips: Chip[] = []): void {
    const render = typeof text === 'string' ? () => this.t(text) : text;
    this.queue = this.queue.then(() => new Promise<void>((resolve) => {
      const typing = this.add('bot', '');
      typing.classList.add('typing');
      typing.innerHTML = '<i></i><i></i><i></i>';
      this.setChips([]);
      setTimeout(() => {
        typing.classList.remove('typing');
        typing.textContent = render();
        this.renders.set(typing, render);
        this.setChips(chips);
        this.scroll();
        resolve();
      }, Math.min(900, 280 + render().length * 4));
    }));
  }

  private add(who: 'bot' | 'me', text: string): HTMLElement {
    const bubble = document.createElement('div');
    bubble.className = `ibot-msg ${who}`;
    bubble.textContent = text;
    this.log.appendChild(bubble);
    this.scroll();
    return bubble;
  }

  private setChips(chips: Chip[]): void {
    this.chipsEl.replaceChildren(...chips.map((chip) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = this.t(chip.label);
      button.dataset['en'] = chip.label;
      button.dataset['value'] = chip.value ?? chip.label;   // the English value drives the logic
      return button;
    }));
  }

  private scroll(): void {
    this.log.scrollTop = this.log.scrollHeight;
  }

  // ---------- understanding the visitor ----------
  private userSays(value: string, shown = value): void {
    this.add('me', shown);
    value = value.replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)));
    const text = value.toLowerCase().trim();

    if (/^(cancel|stop|start over|restart|reset|band karo|rehne do)\b|^(रद्द|रुको|बंद करो|रहने दो|फिर से शुरू)/.test(text)) {
      this.step = 'idle';
      this.draft = this.blank();
      this.bot('No problem, I have cleared it. What would you like to do?', MAIN_CHIPS);
      return;
    }

    // Questions can be asked in the middle of a booking; answer, then continue.
    const freeText = ['name', 'kind', 'time', 'address'].includes(this.step);
    if (this.step !== 'idle' && (freeText || this.step === 'confirm' ? text.includes('?') || /price|कीमत|क़ीमत|दाम/.test(text) : true) && this.isQuestion(text)) {
      if (this.answerQuestion(text)) {
        this.bot('Shall we continue with your booking?', [{ label: 'Continue booking', value: '__continue' }, { label: 'Cancel booking', value: 'cancel' }]);
        return;
      }
    }
    if (text === '__continue') { this.ask(this.step); return; }

    if (this.step !== 'idle') { this.handleStep(text, value.trim()); return; }

    if (this.wantsDaily(text)) { this.startBooking('daily'); return; }
    if (this.wantsBooking(text)) { this.startBooking(this.mentionsFunction(text) ? 'function' : undefined); return; }
    if (/(how many|kitne|kitna jar|guests?|log aa|people|jars? (do )?i need|estimate|कितने|कितना|मेहमान|अंदाज़ा|अंदाजा)/.test(text)) { this.step = 'guests'; this.draft.mode = 'function'; this.ask('guests'); return; }
    if (this.answerQuestion(text)) return;
    if (this.navigate(text)) return;
    if (/^(hi|hello|hey|namaste|namaskar|hii+|good (morning|afternoon|evening))\b|^(नमस्ते|नमस्कार|हेलो|हाय|प्रणाम)/.test(text)) {
      this.bot('Hello! How can I help you today?', MAIN_CHIPS);
      return;
    }
    this.bot('Sorry, I did not get that. I can help you book cold jars, estimate how many you need, or answer questions about price and delivery.', MAIN_CHIPS);
  }

  private isQuestion(text: string): boolean {
    return /\?|price|rate|cost|kitne ka|charges?|deliver|pick ?up|return|contact|call|bottle|cold|thanda|area|city|location|कीमत|क़ीमत|दाम|रेट|डिलीवरी|वापस|संपर्क|बोतल|ठंडा/.test(text);
  }

  private wantsBooking(text: string): boolean {
    return /(book|order|need|want|chahiye|mangwa|bhej|send|jar|camper|reserve|बुक|बुकिंग|ऑर्डर|जार|चाहिए|मंगवा|मँगवा)/.test(text);
  }

  private wantsDaily(text: string): boolean {
    return /(daily|every ?day|roz|rozana|monthly|regular|subscription|shop|dukaan|dukan|office|showroom|clinic|school|coaching|factory|रोज़|रोज|रोजाना|रोज़ाना|मासिक|दुकान|ऑफ़िस|ऑफिस|दफ़्तर|दफ्तर|क्लिनिक|स्कूल|फ़ैक्टरी|फैक्टरी)/.test(text) && !/opening|उद्घाटन/.test(text);
  }

  private mentionsFunction(text: string): boolean {
    return /(function|wedding|shaadi|shadi|marriage|party|birthday|puja|pooja|katha|event|reception|engagement|get.?together|bhandara|jagran|फ़ंक्शन|फंक्शन|शादी|विवाह|पार्टी|जन्मदिन|पूजा|कथा|सगाई|भंडारा|जागरण|समारोह)/.test(text);
  }

  private answerQuestion(text: string): boolean {
    if (/(price|rate|cost|kitne ka|kitna paisa|charges?|paise|rs\b|rupees?|₹|कीमत|क़ीमत|दाम|रेट|पैसे|चार्ज|कितने का)/.test(text)) {
      this.bot('The price depends on the number of jars, the date and the delivery distance. We confirm the exact price when we call or message you about your booking. Daily supply customers get a monthly rate.',
        [{ label: 'Book for a function' }, { label: 'Daily supply for shop/office' }]);
      return true;
    }
    if (/(deliver|pick ?up|return|collect|wapas|empty|डिलीवरी|वापस|ख़ाली|खाली|पहुँचा|पहुंचा)/.test(text)) {
      this.bot('We deliver chilled jars to your address. For a function, we pick up the empty jars after it ends. For daily supply, we swap your empty jars for full ones on each delivery.',
        [{ label: 'Book for a function' }, { label: 'Daily supply for shop/office' }]);
      return true;
    }
    if (/(bottle|500 ?ml|750|1 ?l(itre)?\b|2 ?l(itre)?\b|co.?brand|your logo|custom label|बोतल|लोगो)/.test(text)) {
      this.bot('Indra Pure bottles (500 ml to 2 L) and co-branded bottles are coming soon. Right now we serve 20 L cold jars.',
        [{ label: 'Open Products page', value: 'open products' }, { label: 'Book cold jars', value: 'book' }]);
      return true;
    }
    if (/(cold|thanda|chilled|ice|temperature|ठंडा|ठंडे|ठंडी|बर्फ)/.test(text)) {
      this.bot('The jars arrive chilled and are insulated, with a tap so guests or staff can serve themselves.', [{ label: 'Book cold jars', value: 'book' }]);
      return true;
    }
    if (/(area|city|location|where|kahan|service|pin ?code|कहाँ|कहां|इलाक़|इलाक|शहर|लोकेशन|प्लांट)/.test(text)) {
      this.bot('Our plant is in Vill. & Post Aichana, Tehsil Charkhari, District Mahoba, Uttar Pradesh – 210425. Share your delivery address during booking and our team will confirm delivery to your area.', [{ label: 'Book cold jars', value: 'book' }, { label: 'Talk to the team' }]);
      return true;
    }
    if (/(contact|call|phone|number|whatsapp|talk|baat|team|human|person|support|help ?line|संपर्क|फ़ोन|फोन|नंबर|बात|टीम|सहायता)/.test(text)) {
      this.bot('You can reach the Indra Pure team Monday to Saturday, 9:30 AM to 6:30 PM, at indrapurewater@gmail.com. Our plant: Vill. & Post Aichana, Tehsil Charkhari, District Mahoba, Uttar Pradesh 210425.',
        [{ label: 'Open Contact page', value: 'open contact' }, { label: 'Book cold jars', value: 'book' }]);
      return true;
    }
    return false;
  }

  private navigate(text: string): boolean {
    const pages: Array<[RegExp, string, string]> = [
      [/(product)/, 'products', 'Products'],
      [/(about|company|who are you|kaun)/, 'about', 'About Us'],
      [/(impact|recycl|environment|green)/, 'impact', 'Our Impact'],
      [/(career|job|naukri|hiring|vacanc)/, 'careers', 'Careers'],
      [/(media|news|photo|video)/, 'media', 'Media'],
      [/(contact)/, 'contact', 'Contact Us'],
      [/(privacy)/, 'privacy', 'Privacy Policy'],
      [/(disclaimer|terms)/, 'disclaimer', 'Disclaimer'],
      [/(login|sign ?in|account|register|sign ?up)/, 'login', 'Login'],
      [/(home|main page)/, 'home', 'Home'],
      [/(cold jar|booking page|book page)/, 'coldjars', 'Book Cold Jars']
    ];
    if (!/(open|go|show|take|page|dikhao|kholo|visit|खोलो|खोलें|दिखाओ|दिखाएँ|दिखाइए|पेज)/.test(text) && !/^(products?|about|careers?|contact|media|home|privacy|disclaimer|login)$/.test(text)) return false;
    const hit = pages.find(([pattern]) => pattern.test(text));
    if (!hit) return false;
    this.host.go(hit[1]);
    this.bot(this.t('I have opened {page} for you. Anything else?', { page: this.t(hit[2]) }), MAIN_CHIPS);
    return true;
  }

  // ---------- booking flow ----------
  private startBooking(mode?: 'function' | 'daily'): void {
    this.draft = this.blank();
    if (mode) {
      this.draft.mode = mode;
      this.bot(mode === 'daily' ? 'Great, let us set up a daily supply of chilled 20 L jars.' : 'Great, let us book chilled 20 L jars for your function.');
      this.step = 'name';
    } else {
      this.step = 'mode';
    }
    this.ask(this.step);
  }

  private ask(step: Step): void {
    const daily = this.draft.mode === 'daily';
    switch (step) {
      case 'mode': this.bot('Is this for a function, or a daily supply for a shop or office?', [{ label: 'For a function', value: 'function' }, { label: 'Daily supply', value: 'daily' }]); break;
      case 'name': this.bot('What is your name?'); break;
      case 'phone': this.bot(this.t('Thanks, {name}. What is your 10-digit mobile number?', { name: this.draft.name })); break;
      case 'kind': this.bot(daily ? 'What kind of place is it?' : 'What is the function?', (daily ? PLACE_TYPES : FUNCTION_TYPES).map((label) => ({ label }))); break;
      case 'guests': this.bot('How many guests are you expecting? I will estimate the jars for you.', [{ label: '50' }, { label: '100' }, { label: '200' }, { label: '500' }]); break;
      case 'jars': this.bot(daily ? 'How many jars do you need each day?' : 'How many jars do you need? If you are not sure, tell me the number of guests.',
        daily ? [{ label: '1' }, { label: '2' }, { label: '3' }, { label: '5' }] : [{ label: 'Not sure, estimate for me', value: '__guests' }, { label: '5' }, { label: '10' }, { label: '20' }]); break;
      case 'days': this.bot('On which days should we deliver?', DAY_OPTIONS.map((label) => ({ label }))); break;
      case 'date': this.bot(daily ? 'From which date should we start?' : 'What is the date of the function? You can type it like 15/12 or "tomorrow".', [{ label: 'Today' }, { label: 'Tomorrow' }]); break;
      case 'time': this.bot('What time should we deliver?', [{ label: 'Morning (8–10 AM)' }, { label: 'Before noon' }, { label: 'Afternoon' }, { label: 'Evening' }]); break;
      case 'address': this.bot('Please share the delivery address with area and city.'); break;
      case 'confirm': this.confirm(); break;
      default: this.bot('What would you like to do?', MAIN_CHIPS);
    }
  }

  private handleStep(text: string, raw: string): void {
    const d = this.draft;
    switch (this.step) {
      case 'mode':
        if (/daily|shop|office|roz|रोज़|रोज|दुकान|ऑफ़िस|ऑफिस/.test(text)) d.mode = 'daily';
        else if (/function|event|party|wedding|shaadi|puja|फ़ंक्शन|फंक्शन|शादी|पार्टी|पूजा/.test(text)) d.mode = 'function';
        else { this.ask('mode'); return; }
        this.next('name'); return;
      case 'name':
        if (raw.length < 2 || /\d{5,}/.test(raw)) { this.bot('Please tell me your name.'); return; }
        d.name = raw.replace(/^(my name is|i am|main|mera naam|मेरा नाम|मैं)\s+/i, '').replace(/\s+(hai|hoon|hu|है|हूँ|हूं)$/i, '').slice(0, 60);
        this.next('phone'); return;
      case 'phone': {
        const digits = raw.replace(/\D/g, '');
        if (digits.length < 10) { this.bot('That number looks short. Please type your 10-digit mobile number.'); return; }
        d.phone = digits.slice(-10);
        this.next('kind'); return;
      }
      case 'kind':
        d.kind = raw.slice(0, 60);
        this.next('jars'); return;
      case 'guests': {
        const guests = this.firstNumber(text);
        if (!guests) { this.bot('Please type the number of guests, like 150.'); return; }
        const month = new Date().getMonth() + 1;
        const summer = month >= 3 && month <= 10 ? 3 : 2;   // warmer months: 3 glasses each, winter: 2
        const jars = Math.max(1, Math.ceil((guests * summer) / GLASSES_PER_JAR));
        d.jars = jars; d.mode = 'function';
        this.bot(this.t(jars === 1 ? 'For {guests} guests you need about {jars} jar (each jar fills about 80 glasses, and I assumed {glasses} glasses per guest). You can change this later.' : 'For {guests} guests you need about {jars} jars (each jar fills about 80 glasses, and I assumed {glasses} glasses per guest). You can change this later.', { guests, jars, glasses: summer }));
        if (!d.name) { this.step = 'name'; this.bot('Shall I book them? First, what is your name?'); return; }
        this.next(d.kind ? 'date' : 'kind'); return;
      }
      case 'jars': {
        if (text === '__guests' || /not sure|pata nahi|estimate|don.?t know|guest|पता नहीं|अंदाज़ा|अंदाजा|मेहमान/.test(text)) {
          const guests = /guest|मेहमान/.test(text) ? this.firstNumber(text) : 0;
          if (guests) { this.step = 'guests'; this.handleStep(String(guests), String(guests)); return; }
          this.step = 'guests'; this.ask('guests'); return;
        }
        const jars = this.firstNumber(text);
        if (!jars || jars > 500) { this.bot('Please type the number of jars, like 6.'); return; }
        d.jars = jars;
        this.next(d.mode === 'daily' ? 'days' : 'date'); return;
      }
      case 'days':
        d.days = DAY_OPTIONS.find((option) => option.toLowerCase() === text) ?? raw.slice(0, 60);
        this.next('date'); return;
      case 'date': {
        const date = this.parseDate(text);
        if (!date) { this.bot('I could not read that date. Please type it like 15/12, 15 Dec, or "tomorrow".', [{ label: 'Today' }, { label: 'Tomorrow' }]); return; }
        if (date < this.host.today()) { this.bot('That date has already passed. Please choose a later date.'); return; }
        d.date = date;
        this.next('time'); return;
      }
      case 'time':
        d.time = raw.slice(0, 40);
        this.next('address'); return;
      case 'address':
        if (raw.length < 8) { this.bot('Please share the full address, with area and city.'); return; }
        d.address = raw.slice(0, 240);
        this.next('confirm'); return;
      case 'confirm':
        if (/whatsapp|send|confirm|yes|haan|ha\b|ok|हाँ|हां|भेज|ठीक/.test(text)) {
          this.host.sendWhatsApp(this.message(), (msg) => this.bot(msg));
          this.bot('Our team will confirm the price and delivery slot with you. Anything else I can help with?', MAIN_CHIPS);
          this.step = 'idle';
        } else if (/form|edit|change|फ़ॉर्म|फॉर्म|बदल/.test(text)) {
          this.host.prefillBooking({ ...d });
          this.bot('I have filled the booking form with your details. You can check and change anything there, then press "Send booking on WhatsApp".', MAIN_CHIPS);
          this.step = 'idle';
          if (window.matchMedia('(max-width: 860px)').matches) setTimeout(() => this.toggle(false), 1600);
        } else {
          this.ask('confirm');
        }
        return;
    }
  }

  private next(step: Step): void {
    this.step = step;
    this.ask(step);
  }

  private confirm(): void {
    const d = { ...this.draft };
    const daily = d.mode === 'daily';
    const lines = () => [
      this.t(daily ? 'Daily supply of 20 L cold jars' : '20 L cold jars for a function'),
      `${this.t('Name')}: ${d.name}`, `${this.t('Phone')}: ${d.phone}`,
      `${this.t(daily ? 'Place' : 'Function')}: ${this.t(d.kind)}`,
      `${this.t(daily ? 'Jars per day' : 'Jars')}: ${d.jars}`,
      daily ? `${this.t('Delivery days')}: ${this.t(d.days)}` : '',
      `${this.t(daily ? 'Start date' : 'Date')}: ${this.pretty(d.date)}`,
      `${this.t('Time')}: ${this.t(d.time)}`, `${this.t('Address')}: ${d.address}`
    ].filter(Boolean);
    this.bot(() => `${this.t('Please check your booking:')}\n\n${lines().join('\n')}`,
      [{ label: 'Send on WhatsApp', value: 'send' }, { label: 'Edit in the form', value: 'form' }, { label: 'Start over', value: 'cancel' }]);
  }

  private message(): string {
    const d = this.draft; const t = (s: string) => this.t(s);
    return (d.mode === 'daily' ? [
      t('Hello Indra Pure, I would like a daily supply of 20 L cold jars.'),
      `${t('Name')}: ${d.name}`, `${t('Phone')}: ${d.phone}`, `${t('Place')}: ${t(d.kind)}`, `${t('Jars per day')}: ${d.jars}`,
      `${t('Delivery days')}: ${t(d.days)}`, `${t('Start date')}: ${this.pretty(d.date)}`, `${t('Delivery time')}: ${t(d.time)}`, `${t('Address')}: ${d.address}`
    ] : [
      t('Hello Indra Pure, I would like to book 20 L cold jars for a function.'),
      `${t('Name')}: ${d.name}`, `${t('Phone')}: ${d.phone}`, `${t('Function')}: ${t(d.kind)}`, `${t('Jars')}: ${d.jars}`,
      `${t('Date')}: ${this.pretty(d.date)}`, `${t('Delivery time')}: ${t(d.time)}`, `${t('Address')}: ${d.address}`
    ]).join('\n') + '\n' + t('(Sent with IndraPure AI)');
  }

  // ---------- helpers ----------
  private blank(): BookingDraft {
    return { mode: 'function', name: '', phone: '', kind: '', jars: 0, days: 'Monday to Saturday', date: '', time: '', address: '' };
  }

  private firstNumber(text: string): number {
    const match = text.match(/\d+/);
    return match ? Number(match[0]) : 0;
  }

  private iso(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  private pretty(iso: string): string {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  /** Understands today, tomorrow/kal, parso, 15/12, 15-12-2026, 2026-12-15, 15 dec, dec 15. */
  private parseDate(text: string): string {
    const now = new Date();
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const shift = (days: number) => { const d = new Date(base); d.setDate(d.getDate() + days); return this.iso(d); };
    if (/\b(today|aaj)\b|आज/.test(text)) return shift(0);
    if (/\b(day after tomorrow|parso|parson)\b|परसों/.test(text)) return shift(2);
    if (/\b(tomorrow|kal)\b|कल/.test(text)) return shift(1);

    const make = (day: number, month: number, year?: number): string => {
      if (!day || day > 31 || !month || month > 12) return '';
      let y = year ? (year < 100 ? 2000 + year : year) : base.getFullYear();
      let d = new Date(y, month - 1, day);
      if (d.getMonth() !== month - 1) return '';
      if (!year && d < base) { y += 1; d = new Date(y, month - 1, day); }
      return this.iso(d);
    };
    let m = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    if (m) return make(Number(m[3]), Number(m[2]), Number(m[1]));
    m = text.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/);
    if (m) return make(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined);
    m = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*(?:\s+(\d{4}))?/);
    if (m && MONTHS.includes(m[2])) return make(Number(m[1]), MONTHS.indexOf(m[2]) + 1, m[3] ? Number(m[3]) : undefined);
    m = text.match(/\b([a-z]{3})[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/);
    if (m && MONTHS.includes(m[1])) return make(Number(m[2]), MONTHS.indexOf(m[1]) + 1, m[3] ? Number(m[3]) : undefined);
    return '';
  }
}
