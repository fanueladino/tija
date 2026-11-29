// Selah brief question bank — pure data.
// Question shape:
//   { key, q, help?, type, options?, showIf?(answers)=>bool, required?, hard?, label?, sec?, max?, other?, placeholder?, input?, min?, max? }
//   type: 'text' | 'long' | 'choice' | 'multi' | 'date' | 'scale' | 'links' | 'colour' | 'yesno'
//   required: important — if skipped it becomes an "Open question" in the summary.
//   hard:     must be answered before continuing (due date only; contact is its own screen).
//   label:    short name used in the live brief panel, review screen and summary.
//   sec:      summary section — 'deliverables' | 'message' | 'audience' | 'tone' | 'assets' | 'details' (default)
//   options:  strings, or { value, hint } objects. "Label · spec" strings are shortened to "Label" in titles.
//   other:    true adds a free-text "Other" answer (stored under `${key}_other`).
//   scale:    { min, max, lo, hi } in `scale`.
(function () {
  // ---------- helpers ----------
  const has = (a, k, v) => {
    const x = a[k];
    if (Array.isArray(x)) return x.includes(v);
    return x === v;
  };
  const any = (a, k, list) => list.some(v => has(a, k, v));
  const starts = (a, k, prefix) => {
    const x = a[k];
    const arr = Array.isArray(x) ? x : [x];
    return arr.some(v => typeof v === 'string' && v.startsWith(prefix));
  };

  // Shared option sets
  const TONES = ['Warm', 'Bold', 'Calm', 'Joyful', 'Modern', 'Classic', 'Playful', 'Premium', 'Minimal', 'Earthy', 'Energetic', 'Serious'];
  const BRAND = [
    { value: 'Full brand guide', hint: 'Logo, colours, fonts, rules' },
    { value: 'Logo and colours', hint: 'No written guide' },
    { value: 'Just a logo' },
    { value: 'No brand yet', hint: 'Use your judgement' },
    { value: 'Not sure' }
  ];
  const HAS_BRAND = a => any(a, 'brand', ['Full brand guide', 'Logo and colours', 'Just a logo']);
  const PLATFORMS = ['Instagram', 'Facebook', 'TikTok', 'WhatsApp', 'YouTube', 'LinkedIn', 'X', 'Website', 'Email'];
  const BIBLES = ['NIV', 'ESV', 'NKJV', 'KJV', 'NLT', 'The Message', 'Swahili Union Version (SUV)', 'Biblia Habari Njema', 'Not sure'];

  // Brand questions reused across categories (same keys → one consistent brief)
  const brandQs = (show = () => true) => [
    { key: 'brand', label: 'Brand assets', sec: 'assets', type: 'choice', showIf: show,
      q: 'Do you already have brand assets?', help: 'Anything that keeps this looking like you.', options: BRAND },
    { key: 'brand_links', label: 'Brand files', sec: 'assets', type: 'links', showIf: a => show(a) && HAS_BRAND(a), required: true,
      q: 'Where can I find them?', help: 'A Drive or Dropbox folder with the logo, fonts and any guide.' }
  ];

  // ---------- categories ----------
  const CATEGORIES = [
    { id: 'church', name: 'Church', blurb: 'Sermon series, services, events, Sunday slides',
      icon: '<path d="M16 3v6M13 6h6"/><path d="M8 29V15l8-6 8 6v14"/><path d="M4 29h24"/><path d="M13 29v-6a3 3 0 0 1 6 0v6"/>' },
    { id: 'youversion', name: 'YouVersion', blurb: 'Staff request — sprints, Plans, verses',
      icon: '<path d="M16 8c-3-2-7-2.5-11-2v19c4-.5 8 0 11 2 3-2 7-2.5 11-2V6c-4-.5-8 0-11 2z"/><path d="M16 8v19"/>' },
    { id: 'logo', name: 'Logo & brand', blurb: 'A new mark or a refresh, done properly',
      icon: '<circle cx="16" cy="16" r="11"/><path d="M16 5v22M5 16h22"/><circle cx="16" cy="16" r="4.5"/>' },
    { id: 'business', name: 'Business', blurb: 'Profiles, decks, stationery, signage',
      icon: '<rect x="4" y="10" width="24" height="17" rx="2.5"/><path d="M12 10V7a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3"/><path d="M4 17h24"/>' },
    { id: 'event', name: 'Event', blurb: 'Posters, banners, badges, stage screens',
      icon: '<rect x="4" y="7" width="24" height="21" rx="2.5"/><path d="M4 13h24M10 4v6M22 4v6"/><path d="M16 16.5l1.4 2.9 3.1.4-2.3 2.1.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.1 3.1-.4z"/>' },
    { id: 'social', name: 'Social media', blurb: 'Posts, carousels, stories, a month of content',
      icon: '<rect x="9" y="3" width="14" height="26" rx="3"/><path d="M14 25h4"/><path d="M16 18.5s-4-2.4-4-5a2.2 2.2 0 0 1 4-1.3 2.2 2.2 0 0 1 4 1.3c0 2.6-4 5-4 5z"/>' },
    { id: 'print', name: 'Print', blurb: 'Flyers, brochures, books, packaging',
      icon: '<path d="M9 12V4h14v8"/><rect x="4" y="12" width="24" height="10" rx="2"/><path d="M9 18h14v10H9z"/><path d="M12 22h8M12 25h5"/>' },
    { id: 'video', name: 'Video & motion', blurb: 'Reels, promos, lyric and sermon clips',
      icon: '<rect x="3" y="7" width="26" height="18" rx="3"/><path d="M13.5 12v8l7-4z"/>' },
    { id: 'other', name: 'Something else', blurb: 'Tell me in your own words',
      icon: '<path d="M16 4v6M16 22v6M4 16h6M22 16h6"/><path d="M16 12.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>' }
  ];

  // ---------- banks ----------
  const KIND = {
    series: 'Sermon series', event: 'Event or conference', announce: 'Weekly announcements',
    slides: 'Sunday service slides', social: 'Social media posts', print: 'Print — banner, flyer, programme'
  };

  const church = [
    { key: 'ministry', label: 'Ministry', type: 'choice', other: true,
      q: 'Which ministry or department is this for?',
      options: ['Whole church / Sunday service', 'Youth', 'Children’s ministry', 'Young adults', 'Women’s ministry', 'Men’s ministry', 'Worship & creative arts', 'Missions & outreach', 'Media & communications'] },
    { key: 'kind', label: 'Type of request', type: 'choice', required: true, other: true,
      q: 'What are we making?', help: 'Pick the closest — you can add the rest later.',
      options: Object.values(KIND) },

    // sermon series
    { key: 'series_title', label: 'Series title', sec: 'message', type: 'text', required: true, showIf: a => has(a, 'kind', KIND.series),
      q: 'What’s the series called?', help: 'A working title is fine.', placeholder: 'e.g. Rooted' },
    { key: 'series_theme', label: 'What it’s about', sec: 'message', type: 'long', required: true, showIf: a => has(a, 'kind', KIND.series),
      q: 'In a sentence or two, what is the series about?', help: 'The big idea people should walk away with.' },
    { key: 'series_scripture', label: 'Anchor scripture', sec: 'message', type: 'text', showIf: a => has(a, 'kind', KIND.series),
      q: 'Is there an anchor scripture?', placeholder: 'e.g. Colossians 2:6–7' },
    { key: 'series_speaker', label: 'Speaker(s)', type: 'text', showIf: a => has(a, 'kind', KIND.series),
      q: 'Who’s preaching?', help: 'Names as they should appear, if they appear at all.' },
    { key: 'series_weeks', label: 'Length', type: 'choice', showIf: a => has(a, 'kind', KIND.series),
      q: 'How long does it run?', options: ['One Sunday', '2–3 weeks', '4–6 weeks', '7 weeks or more'] },
    { key: 'series_start', label: 'Series starts', type: 'date', showIf: a => has(a, 'kind', KIND.series),
      q: 'Which Sunday does it start?', help: 'So the graphics land a week before people need them.' },

    // event
    { key: 'event_name', label: 'Event name', sec: 'message', type: 'text', required: true, showIf: a => has(a, 'kind', KIND.event),
      q: 'What’s the event called?', placeholder: 'e.g. Youth Camp 2027' },
    { key: 'event_when', label: 'Date & time', type: 'text', required: true, showIf: a => has(a, 'kind', KIND.event),
      q: 'When is it — dates and times?', placeholder: 'e.g. Sat 14 Dec, 9am – 4pm' },
    { key: 'event_venue', label: 'Venue', type: 'text', required: true, showIf: a => has(a, 'kind', KIND.event),
      q: 'Where is it happening?', help: 'Venue name and area, the way you’d want it printed.' },
    { key: 'event_register', label: 'Registration', type: 'text', showIf: a => has(a, 'kind', KIND.event),
      q: 'How do people register or RSVP?', help: 'A link, a number to WhatsApp, or “just show up”.' },
    { key: 'event_cost', label: 'Cost', type: 'text', showIf: a => has(a, 'kind', KIND.event),
      q: 'Is there a fee?', placeholder: 'e.g. Free, or KES 500 at the door' },

    // announcements
    { key: 'announce_items', label: 'Announcements', sec: 'message', type: 'long', required: true, showIf: a => has(a, 'kind', KIND.announce),
      q: 'List this week’s announcements.', help: 'One per line, with dates, times and who to contact.' },
    { key: 'announce_recurring', label: 'Recurring', type: 'yesno', showIf: a => has(a, 'kind', KIND.announce),
      q: 'Is this a weekly template we’ll reuse?', help: 'If so I’ll build it to be refilled quickly every week.' },

    // slides
    { key: 'slides_content', label: 'Slide content', sec: 'message', type: 'long', required: true, showIf: a => has(a, 'kind', KIND.slides),
      q: 'What goes on the slides?', help: 'Paste the order of service, sermon points, scriptures or song list.' },
    { key: 'slides_software', label: 'Presentation software', type: 'choice', showIf: a => has(a, 'kind', KIND.slides), other: true,
      q: 'What runs the screens on Sunday?', options: ['ProPresenter', 'EasyWorship', 'PowerPoint', 'Keynote', 'Google Slides', 'Not sure'] },

    // social
    { key: 'social_message', label: 'Key message', sec: 'message', type: 'long', required: true, showIf: a => has(a, 'kind', KIND.social),
      q: 'What should the posts say?', help: 'The main message, and any dates or details people must catch.' },

    // print
    { key: 'print_message', label: 'Print content', sec: 'message', type: 'long', required: true, showIf: a => has(a, 'kind', KIND.print),
      q: 'What needs to appear on it?', help: 'Headline, details, contacts — paste it all, I’ll shape it.' },

    // everyone
    { key: 'deliverables', label: 'Deliverables', sec: 'deliverables', type: 'multi', required: true, other: true,
      q: 'Which pieces do you need?', help: 'Choose all that apply. Sizes are the standard ones — tell me if yours differ.',
      options: ['Instagram post · 1080×1350', 'Story / WhatsApp status · 1080×1920', 'Square post · 1080×1080', 'Projector slide · 16:9, 1920×1080', 'Sermon title slide · 16:9', 'YouTube thumbnail · 1280×720', 'Livestream lower thirds', 'Roll-up banner · 85×200 cm', 'Flyer · A5', 'Poster · A3 or A2', 'Programme / bulletin', 'Stage backdrop', 'T-shirt print'] },
    { key: 'print_specs', label: 'Print sizes & printer', sec: 'deliverables', type: 'long',
      showIf: a => any(a, 'deliverables', ['Roll-up banner · 85×200 cm', 'Flyer · A5', 'Poster · A3 or A2', 'Programme / bulletin', 'Stage backdrop', 'T-shirt print']) || has(a, 'kind', KIND.print),
      q: 'Any exact print sizes or printer specs?', help: 'If your printer has asked for bleed, CMYK or a file type, paste it here.' },
    ...brandQs(),
    { key: 'bible', label: 'Bible version', type: 'choice', other: true,
      q: 'Which Bible version should verses use?', help: 'So every verse on screen matches what’s read from the pulpit.', options: BIBLES },
    { key: 'tone', label: 'Tone', sec: 'tone', type: 'multi', max: 3,
      q: 'How should it feel?', help: 'Up to three.', options: ['Reverent', 'Joyful', 'Modern', 'Bold', 'Warm', 'Contemplative', 'Celebratory', 'Urgent', 'Hopeful', 'Gentle'] },
    { key: 'audience', label: 'Audience', sec: 'audience', type: 'multi',
      q: 'Who is it mainly for?', options: ['Whole church', 'Youth (13–19)', 'Young adults', 'Families', 'Children', 'Visitors & community', 'Leaders & volunteers'] },
    { key: 'languages', label: 'Language', type: 'choice', other: true,
      q: 'Which language?', options: ['English', 'Swahili', 'English and Swahili'] },
    { key: 'shown_where', label: 'Where it’s shown', sec: 'deliverables', type: 'multi',
      q: 'Where will people see it?', options: ['Instagram', 'Facebook', 'WhatsApp status & groups', 'Projector in service', 'YouTube / livestream', 'Printed in church', 'Out in the community'] },
    { key: 'must_include', label: 'Must include', type: 'long',
      q: 'Anything that must appear?', help: 'Church logo, partner logos, social handles, website, a pastor’s photo.' },
    { key: 'approver', label: 'Final approval', type: 'text', required: true,
      q: 'Who gives the final yes?', help: 'Name and role, e.g. “Senior Pastor”. Saves a round of surprises.' }
  ];

  const YV_SPRINT = 'Social Sprint';
  const youversion = [
    { key: 'yv_campaign', label: 'Campaign', type: 'choice', required: true, other: true,
      q: 'What is this for?', options: [YV_SPRINT, 'Bible Plan promo', 'Verse of the Day', 'Seasonal / holiday campaign', 'Partner promo', 'App feature', 'Event'] },
    { key: 'yv_sprint', label: 'Sprint & topic', sec: 'message', type: 'text', required: true, showIf: a => has(a, 'yv_campaign', YV_SPRINT),
      q: 'Which Sprint, and what topic?', placeholder: 'e.g. Sprint #22 — Advent' },
    { key: 'yv_topic', label: 'Topic', sec: 'message', type: 'text', required: true, showIf: a => !!a.yv_campaign && !has(a, 'yv_campaign', YV_SPRINT),
      q: 'What’s the topic or angle?', placeholder: 'e.g. Waiting well this Advent' },
    { key: 'yv_central', label: 'Central already posted', type: 'yesno',
      q: 'Has Central already posted on this topic?', help: 'If yes, we localise with a fresh angle instead of mirroring their post.' },
    { key: 'yv_platforms', label: 'Platforms', sec: 'deliverables', type: 'multi', required: true,
      q: 'Which platforms?', options: ['Instagram feed', 'Instagram stories', 'Reels', 'TikTok', 'Facebook', 'X', 'YouTube', 'WhatsApp channel', 'Email', 'Web banner'] },
    { key: 'yv_formats', label: 'Formats', sec: 'deliverables', type: 'multi', required: true, other: true,
      q: 'Which formats?', options: ['Single post · 1080×1350', 'Carousel · up to 10 slides', 'Story · 1080×1920', 'Reel / short video · 1080×1920', 'Square · 1080×1080', 'Landscape · 1920×1080', 'Animated / motion'] },
    { key: 'yv_slides', label: 'Carousel length', sec: 'deliverables', type: 'choice', showIf: a => has(a, 'yv_formats', 'Carousel · up to 10 slides'),
      q: 'How many carousel slides?', help: 'Instagram caps carousels at 10.', options: ['3–5', '6–8', '9–10'] },
    { key: 'yv_refs', label: 'Plan / verse references', sec: 'message', type: 'long', required: true,
      q: 'Which Bible Plan or verse references?', help: 'Exact Plan name and verse references, e.g. “Plan: Waiting Well (5 days) · John 1:5”.' },
    { key: 'yv_version', label: 'Bible version', type: 'choice', other: true,
      q: 'Which version for verse text?', help: 'Verse text is quoted exactly as published.', options: ['NIV', 'ESV', 'NLT', 'NKJV', 'KJV', 'Swahili Union Version (SUV)'] },
    { key: 'yv_copy_state', label: 'Copy status', type: 'choice', required: true,
      q: 'Where is the copy at?', options: [
        { value: 'Locked — use as is', hint: 'Approved wording, no edits' },
        { value: 'Draft — open to edits' },
        { value: 'No copy yet — please write it' }] },
    { key: 'yv_copy', label: 'Copy', sec: 'message', type: 'long', required: true, showIf: a => any(a, 'yv_copy_state', ['Locked — use as is', 'Draft — open to edits']),
      q: 'Paste the copy.', help: 'Slide by slide if it’s a carousel.' },
    { key: 'yv_assets', label: 'Brand assets', sec: 'assets', type: 'choice', required: true,
      q: 'Which brand assets should I use?', help: 'Official brand assets are used as provided — never redrawn or modified.',
      options: ['Official assets — linked below', 'Standard brand kit I already have', 'Partner pack needed as well', 'Not sure yet'] },
    { key: 'yv_asset_links', label: 'Asset links', sec: 'assets', type: 'links', required: true,
      showIf: a => any(a, 'yv_assets', ['Official assets — linked below', 'Partner pack needed as well']),
      q: 'Link the asset folder.', help: 'Drive, Dropbox or the brand portal.' },
    { key: 'yv_localise', label: 'Localisation', type: 'choice',
      q: 'How should it be localised?', options: ['East Africa angle', 'Kenya specifically', 'Swahili version as well', 'Not needed — global'] },
    { key: 'yv_localise_notes', label: 'Localisation notes', type: 'long', showIf: a => !!a.yv_localise && !has(a, 'yv_localise', 'Not needed — global'),
      q: 'Any notes on the local angle?', help: 'Places, phrases, seasons or moments that make it feel close to home.' },
    { key: 'yv_publish', label: 'Publish date', type: 'date', required: true,
      q: 'When does it publish?', help: 'The design due date comes at the end — usually a few days earlier for review.' },
    { key: 'yv_reviewer', label: 'Reviewer', type: 'text', required: true,
      q: 'Who reviews and signs off?', placeholder: 'Name and team' },
    { key: 'yv_doc', label: 'Brief doc / thread', sec: 'assets', type: 'links',
      q: 'Link to the brief doc or Slack thread?', help: 'So all the context lives in one place.' }
  ];

  const MARK = [
    { value: 'Wordmark', hint: 'The name, beautifully set' },
    { value: 'Monogram', hint: 'Initials or a single letter' },
    { value: 'Symbol + name', hint: 'An icon alongside the name' },
    { value: 'Emblem / badge', hint: 'Name inside a shape' },
    { value: 'Mascot', hint: 'A character' },
    { value: 'Not sure — advise me' }
  ];
  const logo = [
    { key: 'l_name', label: 'Name on the logo', sec: 'message', type: 'text', required: true,
      q: 'What’s the name, exactly as it should appear?', help: 'Capitals, spacing and punctuation all matter.' },
    { key: 'l_tagline', label: 'Tagline', sec: 'message', type: 'text',
      q: 'Is there a tagline?', help: 'Leave blank if not — most logos don’t need one.' },
    { key: 'l_what', label: 'What the business does', sec: 'message', type: 'text', required: true,
      q: 'What does the business do, in one sentence?', placeholder: 'e.g. We bake sourdough for Nairobi cafés' },
    { key: 'l_stage', label: 'Stage', type: 'choice',
      q: 'Where is the business right now?', options: ['Brand new', 'Running under two years', 'Established', 'Rebranding'] },
    { key: 'l_existing', label: 'Fresh or evolve', type: 'choice', required: true,
      q: 'Start fresh, or evolve what you have?', options: ['Start completely fresh', 'Evolve the existing logo', 'Not sure'] },
    { key: 'l_existing_link', label: 'Current logo', sec: 'assets', type: 'links',
      showIf: a => any(a, 'l_existing', ['Evolve the existing logo', 'Not sure']) || has(a, 'l_stage', 'Rebranding'),
      q: 'Share the current logo.', help: 'A link to the file or a photo of your signage.' },
    { key: 'l_keep', label: 'Keep from current', type: 'long', showIf: a => has(a, 'l_existing', 'Evolve the existing logo'),
      q: 'What should we keep, and what’s not working?' },
    { key: 'l_audience', label: 'Customers', sec: 'audience', type: 'long', required: true,
      q: 'Who are your customers?', help: 'Age, place, what they care about, why they pick you.' },
    { key: 'l_competitors', label: 'Competitors', type: 'long',
      q: 'Who are you up against?', help: 'Names or links. It helps to stand apart on purpose.' },
    { key: 'l_words', label: 'Personality', sec: 'tone', type: 'text', required: true,
      q: 'Three words for the personality.', placeholder: 'e.g. honest, warm, quietly confident' },
    { key: 'l_not', label: 'Must not feel', sec: 'tone', type: 'text',
      q: 'What must it never feel like?', placeholder: 'e.g. corporate, cheap, childish' },
    { key: 'l_classic', label: 'Classic ↔ modern', sec: 'tone', type: 'scale', scale: { min: 1, max: 5, lo: 'Classic', hi: 'Modern' },
      q: 'Classic or modern?' },
    { key: 'l_playful', label: 'Playful ↔ serious', sec: 'tone', type: 'scale', scale: { min: 1, max: 5, lo: 'Playful', hi: 'Serious' },
      q: 'Playful or serious?' },
    { key: 'l_mark', label: 'Mark type', type: 'choice',
      q: 'What kind of mark do you picture?', options: MARK },
    { key: 'l_love', label: 'Colours loved', sec: 'tone', type: 'colour',
      q: 'Any colours you love?', help: 'Tap a swatch, pick one, or describe it.' },
    { key: 'l_avoid', label: 'Colours to avoid', sec: 'tone', type: 'colour',
      q: 'Any colours to avoid?', help: 'Including competitors’ colours or ones tied to politics.' },
    { key: 'l_uses', label: 'Where it’s used', sec: 'deliverables', type: 'multi', other: true,
      q: 'Where will the logo live?', options: ['Shop signage', 'Website', 'App icon', 'Social avatar', 'Embroidery / uniforms', 'Packaging', 'Vehicle branding', 'Cards & stationery', 'Merchandise'] },
    { key: 'l_admire', label: 'Logos admired', sec: 'assets', type: 'links', required: true,
      q: 'Logos you admire?', help: 'Any brand, any industry. Pinterest or Behance links are perfect.' },
    { key: 'l_meaning', label: 'Meanings to honour/avoid', type: 'long',
      q: 'Any cultural or faith meanings to honour or avoid?', help: 'Symbols, colours or words that carry weight in your community.' },
    { key: 'l_deliverables', label: 'Deliverables', sec: 'deliverables', type: 'multi', required: true,
      q: 'What do you need at the end?', options: ['Logo files · SVG, PNG, PDF', 'Colour palette', 'Font pairing', 'Mini brand guide', 'Full brand guidelines', 'Business card', 'Social media kit', 'Letterhead'] }
  ];

  const PRINTISH = ['Brochure / flyer', 'Business cards', 'Letterhead & stationery', 'Signage', 'Packaging / labels', 'Menu', 'Company profile'];
  const business = [
    { key: 'b_company', label: 'Company', sec: 'message', type: 'text', required: true,
      q: 'What’s the company called?' },
    { key: 'b_what', label: 'What they do', sec: 'message', type: 'text',
      q: 'What does it do, in one sentence?' },
    { key: 'b_need', label: 'Deliverables', sec: 'deliverables', type: 'multi', required: true, other: true,
      q: 'What do you need designed?', options: ['Company profile', 'Pitch deck', 'Social media graphics', 'Brochure / flyer', 'Business cards', 'Letterhead & stationery', 'Signage', 'Packaging / labels', 'Website graphics', 'Email / newsletter', 'Infographic', 'Menu'] },
    { key: 'b_goal', label: 'Goal', sec: 'message', type: 'long', required: true,
      q: 'What should it achieve?', help: 'Win a tender, look established, sell a product, explain a service…' },
    { key: 'b_audience', label: 'Audience', sec: 'audience', type: 'text',
      q: 'Who will read it?', placeholder: 'e.g. procurement teams at NGOs' },
    { key: 'b_pages', label: 'Length', sec: 'deliverables', type: 'text', showIf: a => any(a, 'b_need', ['Company profile', 'Pitch deck', 'Brochure / flyer']),
      q: 'Roughly how many pages or slides?', placeholder: 'e.g. 12 pages' },
    { key: 'b_content', label: 'Content status', type: 'choice', required: true,
      q: 'Is the text ready?', options: ['Ready to go', 'Partly written', 'I need help writing it'] },
    { key: 'b_content_link', label: 'Content', sec: 'assets', type: 'links', showIf: a => any(a, 'b_content', ['Ready to go', 'Partly written']),
      q: 'Link the text and any photos.', help: 'A Google Doc or Drive folder works well.' },
    { key: 'b_qty', label: 'Print quantity', sec: 'deliverables', type: 'text', showIf: a => any(a, 'b_need', PRINTISH),
      q: 'How many will be printed?', help: 'It changes paper and finish choices.', placeholder: 'e.g. 500 cards, 2 banners' },
    ...brandQs(),
    { key: 'tone', label: 'Tone', sec: 'tone', type: 'multi', max: 3, q: 'How should it feel?', help: 'Up to three.', options: TONES },
    { key: 'b_formats', label: 'File formats', sec: 'deliverables', type: 'multi',
      q: 'Which files do you need back?', options: ['Print-ready PDF', 'Digital PDF', 'Editable PowerPoint', 'Google Slides', 'PNG / JPG', 'Source files'] },
    { key: 'must_include', label: 'Must include', type: 'long',
      q: 'Anything that must appear?', help: 'Certifications, partner logos, contacts, a legal line.' }
  ];

  const event = [
    { key: 'e_name', label: 'Event name', sec: 'message', type: 'text', required: true, q: 'What’s the event called?' },
    { key: 'e_type', label: 'Kind of event', type: 'choice', other: true,
      q: 'What kind of event is it?', options: ['Conference', 'Concert', 'Launch', 'Fundraiser', 'Workshop', 'Wedding', 'Graduation', 'Party'] },
    { key: 'e_theme', label: 'Theme / tagline', sec: 'message', type: 'text',
      q: 'Is there a theme or tagline?' },
    { key: 'e_when', label: 'Date & time', type: 'text', required: true,
      q: 'When is it — dates and times?', placeholder: 'e.g. Fri 6 – Sun 8 March, from 9am' },
    { key: 'e_venue', label: 'Venue', type: 'text', required: true,
      q: 'Where is it?', help: 'Venue and area as it should be printed.' },
    { key: 'e_host', label: 'Hosted by', type: 'text', q: 'Who’s hosting?' },
    { key: 'e_entry', label: 'Entry', type: 'choice',
      q: 'How do people get in?', options: ['Free — just show up', 'Free with RSVP', 'Paid tickets', 'Invite only'] },
    { key: 'e_entry_detail', label: 'RSVP / tickets', type: 'text', showIf: a => any(a, 'e_entry', ['Free with RSVP', 'Paid tickets', 'Invite only']),
      q: 'Where do they RSVP or buy tickets, and for how much?', placeholder: 'e.g. bit.ly/… · KES 1,500 early bird' },
    { key: 'e_speakers', label: 'Speakers / performers', type: 'long',
      q: 'Any speakers or performers to feature?', help: 'Names and titles as they should appear.' },
    { key: 'e_photos', label: 'Headshots available', type: 'yesno', showIf: a => !!(a.e_speakers || '').trim(),
      q: 'Do you have good photos of them?', help: 'High resolution, ideally on a plain background.' },
    { key: 'e_sponsors', label: 'Sponsors', type: 'yesno', q: 'Are there sponsor or partner logos?' },
    { key: 'e_sponsor_logos', label: 'Sponsor logos', sec: 'assets', type: 'links', required: true, showIf: a => a.e_sponsors === 'Yes',
      q: 'Link the sponsor logos.', help: 'Vector files (SVG, AI, PDF) print best.' },
    { key: 'e_deliverables', label: 'Deliverables', sec: 'deliverables', type: 'multi', required: true, other: true,
      q: 'Which pieces do you need?', options: ['Save-the-date', 'Instagram post · 1080×1350', 'Story · 1080×1920', 'Countdown series', 'Poster · A3 or A2', 'Flyer · A5', 'Roll-up banner · 85×200 cm', 'Backdrop / step-and-repeat', 'Stage screen · 16:9', 'Tickets', 'Name badges', 'Programme', 'Certificates', 'Signage', 'T-shirts'] },
    { key: 'e_audience', label: 'Audience', sec: 'audience', type: 'text', q: 'Who’s coming?', placeholder: 'e.g. 300 young professionals' },
    ...brandQs(),
    { key: 'tone', label: 'Tone', sec: 'tone', type: 'multi', max: 3, q: 'How should it feel?', help: 'Up to three.', options: TONES }
  ];

  const social = [
    { key: 's_account', label: 'Account', type: 'text', required: true,
      q: 'Which account is this for?', placeholder: 'Brand name and @handle' },
    { key: 's_platforms', label: 'Platforms', sec: 'deliverables', type: 'multi', required: true, q: 'Which platforms?', options: PLATFORMS },
    { key: 's_count', label: 'How much', sec: 'deliverables', type: 'choice', required: true,
      q: 'How much content?', options: ['A single post', '3–5 posts', 'A week of content', 'A month of content', 'Ongoing every month'] },
    { key: 's_formats', label: 'Formats', sec: 'deliverables', type: 'multi', required: true, other: true,
      q: 'Which formats?', options: ['Feed post · 1080×1350', 'Carousel · up to 10 slides', 'Story · 1080×1920', 'Reel cover · 1080×1920', 'Square · 1080×1080', 'Highlight covers', 'Profile banner', 'YouTube thumbnail · 1280×720'] },
    { key: 's_goal', label: 'Goal', sec: 'message', type: 'choice', required: true, other: true,
      q: 'What’s the main goal?', options: ['Get noticed', 'Sell something', 'Promote an event', 'Teach something useful', 'Build community', 'Launch', 'Hiring'] },
    { key: 's_message', label: 'Key message', sec: 'message', type: 'long', required: true,
      q: 'What’s the one thing people should take away?' },
    { key: 's_save', label: 'Why someone would save or share it', sec: 'message', type: 'text',
      q: 'Why would someone save it or send it to a friend?', help: 'Useful, beautiful, true to life — the best posts earn a save or a share.' },
    { key: 's_copy', label: 'Copy status', type: 'choice',
      q: 'Is the copy written?', options: ['Ready to go', 'Rough draft', 'Please write it'] },
    { key: 's_copy_text', label: 'Copy', sec: 'message', type: 'long', showIf: a => any(a, 's_copy', ['Ready to go', 'Rough draft']),
      q: 'Paste the copy.', help: 'Post by post, or slide by slide.' },
    { key: 's_cta', label: 'Call to action', sec: 'message', type: 'text',
      q: 'What should people do next?', placeholder: 'e.g. Book on WhatsApp, link in bio' },
    { key: 's_visuals', label: 'Imagery', type: 'choice',
      q: 'What imagery should we use?', options: ['My own photos', 'Licensed stock photos', 'Illustration', 'Type only'] },
    { key: 's_photo_links', label: 'Photos', sec: 'assets', type: 'links', required: true, showIf: a => has(a, 's_visuals', 'My own photos'),
      q: 'Link your photos.' },
    { key: 's_feed', label: 'Match feed look', type: 'yesno', q: 'Should it match an existing feed look?' },
    { key: 's_feed_link', label: 'Feed to match', sec: 'assets', type: 'links', showIf: a => a.s_feed === 'Yes', q: 'Link the profile or posts to match.' },
    ...brandQs(),
    { key: 'tone', label: 'Tone', sec: 'tone', type: 'multi', max: 3, q: 'How should it feel?', help: 'Up to three.', options: TONES }
  ];

  const print = [
    { key: 'p_item', label: 'Item', sec: 'deliverables', type: 'choice', required: true, other: true,
      q: 'What are we printing?', options: ['Flyer', 'Poster', 'Brochure', 'Banner / roll-up', 'Business cards', 'Book cover', 'Booklet / magazine', 'Packaging / label', 'Certificate', 'Calendar', 'Invitation', 'Stickers'] },
    { key: 'p_size', label: 'Size', sec: 'deliverables', type: 'choice', required: true,
      q: 'What size?', options: ['A6', 'A5', 'A4', 'A3', 'A2', 'A1', 'DL · 99×210 mm', 'Business card · 85×55 mm', 'Roll-up · 85×200 cm', 'Custom size'] },
    { key: 'p_custom', label: 'Custom size', sec: 'deliverables', type: 'text', required: true, showIf: a => has(a, 'p_size', 'Custom size'),
      q: 'What are the exact dimensions?', placeholder: 'e.g. 600 × 900 mm' },
    { key: 'p_sides', label: 'Sides / pages', sec: 'deliverables', type: 'choice',
      q: 'Single-sided, double-sided or pages?', options: ['Single-sided', 'Double-sided', 'Multi-page'] },
    { key: 'p_pages', label: 'Page count', sec: 'deliverables', type: 'text', showIf: a => has(a, 'p_sides', 'Multi-page'),
      q: 'How many pages?', help: 'Booklets need a multiple of four.' },
    { key: 'p_qty', label: 'Quantity', sec: 'deliverables', type: 'text', q: 'How many copies?', placeholder: 'e.g. 1,000' },
    { key: 'p_printer', label: 'Printing', type: 'choice',
      q: 'Who’s printing it?', options: ['I have a printer', 'Please recommend one', 'You handle the printing'] },
    { key: 'p_printer_specs', label: 'Printer specs', type: 'long', showIf: a => has(a, 'p_printer', 'I have a printer'),
      q: 'What does your printer need?', help: 'Bleed, colour mode, file type. Most printers here want 3 mm bleed and a CMYK PDF — ask them if unsure.' },
    { key: 'p_paper', label: 'Paper', type: 'choice',
      q: 'What paper feel?', options: ['Standard', 'Thick and sturdy', 'Glossy', 'Matte', 'Recycled / kraft', 'Not sure — advise me'] },
    { key: 'p_finish', label: 'Finishes', type: 'multi',
      q: 'Any special finishes?', options: ['Matte lamination', 'Gloss lamination', 'Spot UV', 'Foil', 'Embossing', 'Die-cut shape', 'Rounded corners', 'None / not sure'] },
    { key: 'p_content', label: 'Content', sec: 'message', type: 'long', required: true,
      q: 'What text goes on it?', help: 'Paste it all — headline, details, contacts.' },
    ...brandQs(),
    { key: 'tone', label: 'Tone', sec: 'tone', type: 'multi', max: 3, q: 'How should it feel?', help: 'Up to three.', options: TONES }
  ];

  const video = [
    { key: 'v_type', label: 'Video type', type: 'choice', required: true, other: true,
      q: 'What kind of video?', options: ['Promo / ad', 'Sermon clip', 'Event recap', 'Lyric video', 'Animated text / motion graphics', 'Explainer', 'Talking-head edit', 'Countdown', 'Intro / outro'] },
    { key: 'v_message', label: 'Key message', sec: 'message', type: 'long', required: true,
      q: 'What should viewers feel or do by the end?' },
    { key: 'v_length', label: 'Length', sec: 'deliverables', type: 'choice', required: true,
      q: 'How long?', options: ['Up to 15 s', '15–30 s', '30–60 s', '1–3 min', 'Longer than 3 min'] },
    { key: 'v_aspect', label: 'Aspect ratio', sec: 'deliverables', type: 'multi', required: true,
      q: 'Which shapes?', options: ['Vertical · 9:16', 'Portrait · 4:5', 'Square · 1:1', 'Landscape · 16:9'] },
    { key: 'v_footage', label: 'Footage', type: 'choice',
      q: 'Where does the footage come from?', options: ['I have footage', 'Licensed stock', 'Animation only', 'A mix'] },
    { key: 'v_footage_links', label: 'Footage', sec: 'assets', type: 'links', required: true, showIf: a => any(a, 'v_footage', ['I have footage', 'A mix']),
      q: 'Link the footage.', help: 'Original files, not WhatsApp copies — they lose quality.' },
    { key: 'v_music', label: 'Music', type: 'choice',
      q: 'And the music?', options: ['I have a track', 'Please source licensed music', 'No music'] },
    { key: 'v_vo', label: 'Voiceover', type: 'choice',
      q: 'Is there a voiceover?', options: ['Already recorded', 'Need a script and voice', 'No voiceover'] },
    { key: 'v_script', label: 'Script', sec: 'message', type: 'long', showIf: a => has(a, 'v_vo', 'Already recorded') || has(a, 'v_type', 'Lyric video'),
      q: 'Paste the script or lyrics.' },
    { key: 'v_captions', label: 'Captions', type: 'choice',
      q: 'Captions?', options: ['Burned into the video', 'Separate SRT file', 'No captions'] },
    { key: 'v_caption_lang', label: 'Caption language', type: 'choice', showIf: a => !!a.v_captions && !has(a, 'v_captions', 'No captions'),
      q: 'Captions in which language?', options: ['English', 'Swahili', 'Both'] },
    { key: 'v_platforms', label: 'Platforms', sec: 'deliverables', type: 'multi', q: 'Where will it play?', options: ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'WhatsApp', 'Big screen', 'Website'] },
    { key: 'v_refs', label: 'Style references', sec: 'assets', type: 'links', required: true,
      q: 'Any videos whose style you love?', help: 'Links to reels or YouTube videos.' },
    ...brandQs(),
    { key: 'tone', label: 'Tone', sec: 'tone', type: 'multi', max: 3, q: 'How should it feel?', help: 'Up to three.', options: TONES }
  ];

  const other = [
    { key: 'o_what', label: 'The request', sec: 'message', type: 'long', required: true,
      q: 'Tell me what you need, in your own words.', help: 'The more context, the better.' },
    { key: 'o_why', label: 'Purpose', sec: 'message', type: 'long',
      q: 'What is it for, and what should it achieve?' },
    { key: 'o_deliverables', label: 'Deliverables', sec: 'deliverables', type: 'long', required: true,
      q: 'What do you want to receive at the end?', help: 'Files, sizes, how many.' },
    { key: 'o_audience', label: 'Audience', sec: 'audience', type: 'text', q: 'Who is it for?' },
    ...brandQs(),
    { key: 'tone', label: 'Tone', sec: 'tone', type: 'multi', max: 3, q: 'How should it feel?', help: 'Up to three.', options: TONES }
  ];

  // ---------- common tail ----------
  const URGENCY = [
    { value: 'flexible', label: 'Flexible', hint: 'Whenever fits the schedule' },
    { value: 'standard', label: 'Standard', hint: 'By the due date' },
    { value: 'soon', label: 'Soon', hint: 'Earlier would really help' },
    { value: 'rush', label: 'Rush', hint: 'Jump the queue — rush fee may apply' }
  ];
  const COMMON = [
    { key: 'due', label: 'Due', type: 'date', hard: true, required: true,
      q: 'When do you need the final files?', help: 'The day you need them in hand, not the day it goes live.' },
    { key: 'urgency', label: 'Urgency', type: 'choice', options: URGENCY,
      q: 'How tight is it?' },
    { key: 'refs', label: 'References & assets', sec: 'assets', type: 'links',
      q: 'Any references or files to share?', help: 'Drive, Dropbox, Pinterest boards, photos, past work you liked.' },
    { key: 'budget', label: 'Budget', type: 'choice', showIf: (a, cat) => cat !== 'youversion',
      q: 'Is there a budget in mind?', help: 'Optional — it helps me suggest the right scope.',
      options: ['Under KES 5,000', 'KES 5,000 – 15,000', 'KES 15,000 – 40,000', 'KES 40,000 – 100,000', 'Over KES 100,000', 'Prefer to discuss'] },
    { key: 'notes', label: 'Anything else', type: 'long',
      q: 'Anything else I should know?', help: 'Deadlines behind the deadline, people to keep in the loop, worries.' }
  ];

  // Title templates: (answers, shortList) => string. shortList = short deliverable names.
  const TITLES = {
    church: (a, d) => (a.series_title || a.event_name || a.kind_other || (a.kind && a.kind.replace(/ —.*/, '')) || 'Church request'),
    youversion: (a, d) => (a.yv_sprint || a.yv_topic || a.yv_campaign || 'YouVersion request'),
    logo: (a) => (a.l_name ? a.l_name + ' — logo' : 'New logo'),
    business: (a) => (a.b_company || 'Business design'),
    event: (a) => (a.e_name || 'Event design'),
    social: (a) => (a.s_account ? a.s_account + ' social' : 'Social content'),
    print: (a) => (a.p_item ? (a.p_item_other || a.p_item) + ' print' : 'Print job'),
    video: (a) => (a.v_type ? (a.v_type_other || a.v_type) : 'Video'),
    other: (a) => ((a.o_what || '').split(/[.\n]/)[0].slice(0, 48) || 'Design request')
  };
  const DELIVERABLE_KEYS = ['deliverables', 'yv_formats', 'l_deliverables', 'b_need', 'e_deliverables', 's_formats', 'p_item', 'v_aspect'];

  window.SelahQuestions = {
    CATEGORIES,
    BANK: { church, youversion, logo, business, event, social, print, video, other },
    COMMON,
    URGENCY,
    TITLES,
    DELIVERABLE_KEYS,
    SECTIONS: { deliverables: 'Deliverables', message: 'Key messages', audience: 'Audience', tone: 'Tone & look', assets: 'Assets', details: 'Details' }
  };
})();
