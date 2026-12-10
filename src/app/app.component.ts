import { AfterViewInit, Component, HostListener, ViewEncapsulation } from '@angular/core';
import { AboutUsComponent } from './about-us/about-us.component';
import { ProductsComponent } from './products/products.component';
import { CareersComponent } from './careers/careers.component';
import { ContactUsComponent } from './contact-us/contact-us.component';
import { ColdJarsComponent } from './cold-jars/cold-jars.component';
import { BookingDraft, IndraBot } from './indra-bot';
import { I18n, Lang } from './i18n';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    AboutUsComponent,
    ProductsComponent,
    CareersComponent,
    ContactUsComponent,
    ColdJarsComponent
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
  encapsulation: ViewEncapsulation.None
})
export class AppComponent implements AfterViewInit {
  /** Replace with the real WhatsApp number (country code + number, no + or spaces), e.g. '919876543210'. */
  private readonly whatsapp = '919380709503';

  private assistant?: IndraBot;
  private readonly i18n = new I18n();
  private readonly t = (en: string, vars?: Record<string, string | number>) => this.i18n.t(en, vars);
  private currentPage = 'home';
  private refreshEstimate: () => void = () => undefined;

  /** Bottles that are coming soon. */
  private readonly sizes = ['500 ml', '750 ml', '1 L', '2 L'];

  /** One 20 L jar holds 80 glasses of 250 ml. */
  private readonly glassesPerJar = 80;

  /** Page id -> address shown after the # in the browser bar. */
  private readonly paths: Record<string, string> = {
    home: 'home', coldjars: 'cold-jars', about: 'about-us', products: 'products', impact: 'our-impact',
    media: 'media', careers: 'careers', contact: 'contact-us', login: 'login', register: 'register',
    privacy: 'privacy-policy', disclaimer: 'disclaimer'
  };

  private readonly titles: Record<string, string> = {
    home: 'Chilled 20 L Water Jars for Functions, Shops and Offices', coldjars: 'Book 20 L Cold Jars', about: 'About Us', products: 'Products', impact: 'Our Impact',
    media: 'Media', careers: 'Careers', contact: 'Contact Us', login: 'Login', register: 'Create an account',
    privacy: 'Privacy Policy', disclaimer: 'Disclaimer'
  };

  private readonly industries: Array<[string, string]> = [
    ['Weddings', '<path d="M8.5 21a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11zM15.5 21a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11zM10 6l2-3 2 3-2 2z"/>'],
    ['Birthday Parties', '<path d="M4 21h16M5 21v-8h14v8M5 16c2 1.5 4 1.5 7 0s5-1.5 7 0M12 13V9M12 6.5c-.8-1-.8-2 0-3.5.8 1.5.8 2.5 0 3.5z"/>'],
    ['Pujas &amp; Kathas', '<path d="M12 3c-1.6 2-1.6 3.6 0 5 1.6-1.4 1.6-3 0-5zM7 12h10l-1.5 4h-7zM5 21h14M9 16l-1 5M15 16l1 5M12 8v4"/>'],
    ['Corporate Events', '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>'],
    ['Offices', '<path d="M3 21h18M5 21V4h14v17M9 8h2M13 8h2M9 12h2M13 12h2M9 16h2M13 16h2"/>'],
    ['Shops &amp; Showrooms', '<path d="M4 10h16l-1.5-5h-13zM5 10v11h14V10M10 21v-6h4v6M4 10c0 1.7 1.8 2.5 4 2.5s4-.8 4-2.5c0 1.7 1.8 2.5 4 2.5s4-.8 4-2.5"/>'],
    ['Schools &amp; Colleges', '<path d="M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5M22 9v6"/>'],
    ['Clinics', '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>']
  ];

  ngAfterViewInit(): void {
    this.renderSizes();
    this.setupColdJars();
    this.assistant = new IndraBot({
      go: (page) => this.go(page),
      sendWhatsApp: (message, say) => this.sendWhatsApp(message, say),
      prefillBooking: (draft) => this.prefillBooking(draft),
      today: () => this.today(),
      t: (en, vars) => this.t(en, vars)
    });
    this.assistant.mount();
    this.i18n.onChange(() => {
      this.assistant?.relabel();
      this.setBookingMode(this.bookingMode());
      this.refreshEstimate();
      document.title = `${this.t(this.titles[this.currentPage] ?? 'Indra Pure')} | Indra Pure`;
    });
    this.i18n.apply();
    document.title = `${this.t(this.titles[this.currentPage] ?? 'Indra Pure')} | Indra Pure`;
    this.renderIndustries();
    this.addBreadcrumbs();
    this.openPageFromUrl();
    window.addEventListener('popstate', () => this.openPageFromUrl(false));
  }

  @HostListener('document:click', ['$event'])
  handleClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const goElement = target.closest<HTMLElement>('[data-go], a[href="#"]');
    if (goElement) {
      if (goElement.tagName === 'A') event.preventDefault();
      const page = goElement.dataset['go'];
      if (page) {
        this.go(page, goElement.dataset['p']);
      }
    }

    const langButton = target.closest<HTMLElement>('[data-lang]');
    if (langButton) {
      const lang = langButton.dataset['lang'] === 'hi' ? 'hi' : 'en';
      if (lang !== this.i18n.lang) this.i18n.set(lang as Lang);
      return;
    }

    const botElement = target.closest<HTMLElement>('[data-bot]');
    if (botElement) {
      this.assistant?.open(botElement.dataset['bot']);
    }

    const scrollElement = target.closest<HTMLElement>('[data-scroll]');
    if (scrollElement) {
      this.byId(scrollElement.dataset['scroll'] ?? '')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    const natureElement = target.closest<HTMLElement>('[data-nat]');
    if (natureElement) {
      const select = this.byId<HTMLSelectElement>('k');
      if (select) select.value = natureElement.dataset['nat'] ?? '';
      this.byId('f')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  @HostListener('document:submit', ['$event'])
  handleSubmit(event: SubmitEvent): void {
    const form = event.target as HTMLFormElement | null;
    if (!form) return;

    if (form.id === 'f') {
      event.preventDefault();
      this.submitContact();
    } else if (form.id === 'bf') {
      event.preventDefault();
      this.submitBooking();
    } else if (form.id === 'lf') {
      event.preventDefault();
      this.submitLogin();
    } else if (form.id === 'rf') {
      event.preventDefault();
      this.submitRegister();
    }
  }

  private go(id: string, product?: string, updateUrl = true): void {
    if (!this.byId(id)?.classList.contains('pg')) id = 'home';

    if (updateUrl) {
      const hash = `#/${this.paths[id] ?? id}`;
      if (window.location.hash !== hash) window.history.pushState({}, '', this.urlWithHash(hash));
    }
    this.currentPage = id;
    document.title = `${this.t(this.titles[id] ?? 'Indra Pure')} | Indra Pure`;

    document.querySelectorAll<HTMLElement>('.pg').forEach((page) => {
      page.classList.toggle('on', page.id === id);
    });

    document.querySelectorAll<HTMLElement>('nav button').forEach((button) => {
      button.classList.toggle('on', button.dataset['go'] === id);
    });

    const productSelect = this.byId<HTMLSelectElement>('s');
    const natureSelect = this.byId<HTMLSelectElement>('k');

    if (product && productSelect && natureSelect) {
      if (Array.from(productSelect.options).some((option) => option.value === product)) {
        productSelect.value = product;
        const natureMatch = Array.from(natureSelect.options).some((option) => option.value === product);
        natureSelect.value = natureMatch ? product : 'Product enquiry';
      } else if (Array.from(natureSelect.options).some((option) => option.value === product)) {
        natureSelect.value = product;
      }
    }

    const band = this.byId<HTMLElement>('band');
    if (band) {
      band.style.display = ['home', 'coldjars', 'contact', 'login', 'register', 'privacy', 'disclaimer'].includes(id) ? 'none' : '';
    }

    window.scrollTo(0, 0);
  }


  /** Reads the page from '#/products' style addresses (also accepts old '/products' links). */
  private openPageFromUrl(updateUrl = true): void {
    const fromHash = window.location.hash.replace(/^#\/?/, '');
    const fromPath = window.location.pathname.split('/').filter(Boolean).pop() ?? '';
    const key = (fromHash || fromPath).replace(/\/+$/, '').toLowerCase();
    const pages: Record<string, string> = {
      '': 'home', home: 'home', 'index.html': 'home', 'cold-jars': 'coldjars', coldjars: 'coldjars', book: 'coldjars', 'about-us': 'about', about: 'about',
      products: 'products', 'our-impact': 'impact', impact: 'impact',
      media: 'media', 'our-media': 'media', careers: 'careers', career: 'careers',
      'contact-us': 'contact', contact: 'contact', login: 'login', register: 'register',
      'privacy-policy': 'privacy', privacy: 'privacy', disclaimer: 'disclaimer'
    };
    const page = pages[key] ?? 'home';
    this.go(page, undefined, false);
    if (updateUrl && fromHash && !pages[key]) window.history.replaceState({}, '', this.urlWithHash('#/home'));
  }

  /** Fills the coming-soon size chips on the home page and the product list on the contact form. */
  private renderSizes(): void {
    const chips = this.byId<HTMLElement>('chips');
    if (chips && !chips.childElementCount) {
      this.sizes.forEach((size) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = size;
        chip.dataset['go'] = 'products';
        chips.appendChild(chip);
      });
    }

    const select = this.byId<HTMLSelectElement>('s');
    if (select && !select.options.length) {
      select.add(new Option('Choose a product', ''));
      select.add(new Option('20 L cold jar (available now)', '20 L cold jar'));
      this.sizes.forEach((size) => select.add(new Option(`${size} (coming soon)`, size)));
      select.add(new Option('Co-branded bottles (coming soon)', 'Co-branded bottles'));
    }
  }

  /** Jar estimate and booking form defaults on the cold jar page. */
  private setupColdJars(): void {
    const guests = this.byId<HTMLInputElement>('cg');
    const season = this.byId<HTMLSelectElement>('cs');
    const result = this.byId<HTMLElement>('cr');
    const resultLabel = this.byId<HTMLElement>('crl');
    const jarsInput = this.byId<HTMLInputElement>('bq');
    const dateInput = this.byId<HTMLInputElement>('bd');

    const estimate = (): number => {
      const people = Math.max(0, Math.floor(Number(guests?.value) || 0));
      const glasses = Number(season?.value) || 3;
      return people ? Math.ceil((people * glasses) / this.glassesPerJar) : 0;
    };
    const update = (): void => {
      const jars = estimate();
      if (result) result.textContent = String(jars);
      if (resultLabel) resultLabel.textContent = this.t(jars === 1 ? 'jar of 20 L' : 'jars of 20 L');
    };
    this.refreshEstimate = update;
    guests?.addEventListener('input', update);
    season?.addEventListener('change', update);
    update();

    this.byId('cuse')?.addEventListener('click', () => {
      this.setBookingMode('function');
      if (jarsInput) jarsInput.value = String(Math.max(1, estimate()));
      this.byId('cj-book')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    if (dateInput) dateInput.min = this.today();

    // Function booking vs daily supply
    document.querySelectorAll<HTMLInputElement>('input[name="bm"]').forEach((radio) => {
      radio.addEventListener('change', () => this.setBookingMode(radio.value));
    });
    document.querySelectorAll<HTMLElement>('[data-mode]').forEach((button) => {
      button.addEventListener('click', () => this.setBookingMode(button.dataset['mode'] ?? 'function'));
    });
    this.setBookingMode('function');
  }

  /** Fills the booking form with details collected by IndraPure AI. */
  private prefillBooking(draft: BookingDraft): void {
    this.go('coldjars');
    this.setBookingMode(draft.mode);
    const set = (id: string, value: string) => {
      const field = this.byId<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(id);
      if (field) field.value = value;
    };
    const choose = (id: string, value: string) => {
      const select = this.byId<HTMLSelectElement>(id);
      if (!select) return;
      const match = Array.from(select.options).find((option) => option.value.toLowerCase() === value.toLowerCase());
      select.value = match ? match.value : 'Other';
    };
    set('bn', draft.name);
    set('bp', draft.phone);
    choose(draft.mode === 'daily' ? 'bb' : 'bt', draft.kind);
    set('bq', String(draft.jars || 1));
    if (draft.mode === 'daily') choose('bw', draft.days);
    set('bd', draft.date);
    const time = draft.time.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    let note = '';
    if (time && !/[–-]/.test(draft.time)) {
      let hour = Number(time[1]) % 12;
      if ((time[3] ?? '').toLowerCase() === 'pm') hour += 12;
      if (!time[3] && hour < 7) hour += 12;
      set('bh', `${String(hour).padStart(2, '0')}:${time[2] ?? '00'}`);
    } else if (draft.time) {
      note = `Delivery time: ${draft.time}`;
    }
    set('ba', draft.address);
    set('bx', note);
    setTimeout(() => this.byId('cj-book')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  }

  private bookingMode(): string {
    return document.querySelector<HTMLInputElement>('input[name="bm"]:checked')?.value ?? 'function';
  }

  private setBookingMode(mode: string): void {
    const daily = mode === 'daily';
    const radio = document.querySelector<HTMLInputElement>(`input[name="bm"][value="${daily ? 'daily' : 'function'}"]`);
    if (radio) radio.checked = true;
    document.querySelectorAll<HTMLElement>('[data-for]').forEach((field) => {
      field.hidden = field.dataset['for'] !== (daily ? 'daily' : 'function');
    });
    const jarsLabel = this.byId('bql');
    const dateLabel = this.byId('bdl');
    if (jarsLabel) jarsLabel.textContent = this.t(daily ? 'Jars per day' : 'Number of jars');
    if (dateLabel) dateLabel.textContent = this.t(daily ? 'Start date' : 'Date of function');
    const jars = this.byId<HTMLInputElement>('bq');
    if (jars && daily && jars.value === '6') jars.value = '2';
    if (jars && !daily && jars.value === '2') jars.value = '6';
  }

  /** Today's date as yyyy-mm-dd in the visitor's own time zone. */
  private today(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  private renderIndustries(): void {
    const container = this.byId<HTMLElement>('ind');
    if (!container) return;

    this.industries.forEach(([name, iconPath]) => {
      const item = document.createElement('div');
      item.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${iconPath}</svg><span>${name}</span>`;
      container.appendChild(item);
    });
  }

  private addBreadcrumbs(): void {
    const names: Record<string, string> = {
      about: 'About Us',
      products: 'Products',
      impact: 'Our Impact',
      media: 'Media',
      careers: 'Careers',
      contact: 'Contact Us',
      privacy: 'Privacy Policy',
      disclaimer: 'Disclaimer'
    };

    document.querySelectorAll<HTMLElement>('.pg .phero .wrap').forEach((wrapper) => {
      const page = wrapper.closest<HTMLElement>('.pg')?.id ?? '';
      if (!names[page] || wrapper.querySelector('.crumb')) return;

      const crumb = document.createElement('p');
      crumb.className = 'crumb';
      crumb.innerHTML = `<span data-go="home">Home</span> | <b>${names[page]}</b>`;
      wrapper.insertBefore(crumb, wrapper.firstChild);
    });
  }

  private submitContact(): void {
    const value = (id: string) => this.byId<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(id)?.value.trim() ?? '';
    const say = (message: string) => {
      const status = this.byId<HTMLElement>('status');
      if (status) status.textContent = message;
    };

    if (!value('n') || !value('p')) {
      say(this.t('Please enter your name and phone number.'));
      return;
    }

    if (!this.byId<HTMLInputElement>('ck')?.checked) {
      say(this.t('Please agree to the Privacy Policy and Terms to continue.'));
      return;
    }

    const t = (x: string) => this.t(x);
    const message = [
      t('Hello Indra Pure, I would like to talk to you.'),
      `${t('Name')}: ${value('n')}`,
      `${t('Phone')}: ${value('p')}`,
      value('e') ? `${t('Email')}: ${value('e')}` : '',
      value('c') ? `${t('City')}: ${value('c')}` : '',
      `${t('Enquiry')}: ${t(value('k'))}`,
      value('s') ? `${t('Product')}: ${t(value('s'))}` : '',
      value('d') ? `${t('Message')}: ${value('d')}` : ''
    ].filter(Boolean).join('\n');

    this.sendWhatsApp(message, say);
  }

  private submitBooking(): void {
    const value = (id: string) => this.byId<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(id)?.value.trim() ?? '';
    const say = (message: string) => {
      const status = this.byId<HTMLElement>('bs');
      if (status) status.textContent = message;
    };

    const daily = this.bookingMode() === 'daily';
    const jars = Math.floor(Number(value('bq')));
    if (!value('bn')) { say(this.t('Please enter your name.')); return; }
    if (value('bp').replace(/\D/g, '').length < 10) { say(this.t('Please enter a 10-digit phone number.')); return; }
    if (!value('bd')) { say(this.t(daily ? 'Please choose a start date.' : 'Please choose the date of your function.')); return; }
    if (value('bd') < this.today()) { say(this.t('That date has already passed. Please choose a later date.')); return; }
    if (!jars || jars < 1) { say(this.t(daily ? 'Please enter how many jars you need each day.' : 'Please enter how many jars you need.')); return; }
    if (!value('ba')) { say(this.t('Please enter the delivery address.')); return; }
    if (!this.byId<HTMLInputElement>('bk')?.checked) { say(this.t('Please agree to the Privacy Policy and Terms to continue.')); return; }

    const [year, month, day] = value('bd').split('-');
    const t = (x: string) => this.t(x);
    const message = (daily ? [
      t('Hello Indra Pure, I would like a daily supply of 20 L cold jars.'),
      `${t('Name')}: ${value('bn')}`,
      `${t('Phone')}: ${value('bp')}`,
      `${t('Place')}: ${t(value('bb'))}`,
      `${t('Jars per day')}: ${jars}`,
      `${t('Delivery days')}: ${t(value('bw'))}`,
      `${t('Start date')}: ${day}/${month}/${year}`,
      value('bh') ? `${t('Delivery time')}: ${t(value('bh'))}` : '',
      `${t('Address')}: ${value('ba')}`,
      value('bx') ? `${t('Note')}: ${value('bx')}` : ''
    ] : [
      t('Hello Indra Pure, I would like to book 20 L cold jars for a function.'),
      `${t('Name')}: ${value('bn')}`,
      `${t('Phone')}: ${value('bp')}`,
      `${t('Function')}: ${t(value('bt'))}`,
      `${t('Jars')}: ${jars}`,
      `${t('Date')}: ${day}/${month}/${year}`,
      value('bh') ? `${t('Delivery time')}: ${t(value('bh'))}` : '',
      `${t('Address')}: ${value('ba')}`,
      value('bx') ? `${t('Note')}: ${value('bx')}` : ''
    ]).filter(Boolean).join('\n');

    this.sendWhatsApp(message, say);
  }

  private sendWhatsApp(message: string, say: (message: string) => void): void {
    if (/X/.test(this.whatsapp)) {
      say(`${this.t('WhatsApp is not connected yet. Your message:')}\n\n${message}`);
      return;
    }
    window.open(`https://wa.me/${this.whatsapp}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
    say(this.t('WhatsApp opened with your message. Press send there to finish.'));
  }

  private submitLogin(): void {
    const username = this.byId<HTMLInputElement>('lu')?.value.trim() ?? '';
    const password = this.byId<HTMLInputElement>('lp')?.value ?? '';
    const status = this.byId<HTMLElement>('ls');
    if (!username || !password) {
      if (status) status.textContent = this.t('Please enter your email or phone and your password.');
      return;
    }
    if (status) status.textContent = this.t('Accounts are not connected yet. They will work once the website is linked to its server. Nothing was saved or sent.');
  }

  private submitRegister(): void {
    const value = (id: string) => this.byId<HTMLInputElement>(id)?.value.trim() ?? '';
    const password = this.byId<HTMLInputElement>('rw')?.value ?? '';
    const status = this.byId<HTMLElement>('rs');
    const say = (message: string) => { if (status) status.textContent = message; };

    if (!value('rn') || !value('rp')) { say(this.t('Please enter your name and phone number.')); return; }
    if (value('re') && value('re').indexOf('@') < 1) { say(this.t('That email address does not look right.')); return; }
    if (password.length < 8) { say(this.t('Use a password of at least 8 characters.')); return; }
    if (password !== (this.byId<HTMLInputElement>('rv')?.value ?? '')) { say(this.t('The two passwords do not match.')); return; }
    if (!this.byId<HTMLInputElement>('rk')?.checked) { say(this.t('Please agree to the Privacy Policy and Terms to continue.')); return; }

    say(this.t('Accounts are not connected yet. They will work once the website is linked to its server. Nothing was saved or sent.'));
  }

  /** Builds the address from the current page, so the <base href> tag does not change it. */
  private urlWithHash(hash: string): string {
    return `${window.location.pathname}${window.location.search}${hash}`;
  }

  private byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
    return document.getElementById(id) as T | null;
  }
}