const http = require('node:http');

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:3198');
  const dealTypes = ['BUY', 'RENT', 'RESALE', 'LEASE'];
  const id = Number(url.pathname.split('/').at(-1));
  const record = (bedrooms, deal, listing_id) => ({
    listing_id, title: 'QA Chennai apartment', transaction_type: deal,
    bedrooms, bathrooms: 2, property_type: 'APARTMENT', locality: 'Anna Nagar',
    city: 'Chennai', price_paise: 750000000, price_display: '₹75 L',
    area_value: 1200, area_unit: 'SQFT', verification_status: 'VERIFIED', listing_status: 'AVAILABLE',
    cover_image_url: 'http://127.0.0.1:3198/photo.svg',
    gallery: Array.from({ length: 5 }, (_, i) => 'http://127.0.0.1:3198/photo.svg?i=' + i),
  });
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'GET') { res.writeHead(405).end(); return; }
  if (url.pathname === '/photo.svg') {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#93c5e8"/><path d="M100 660V390L580 130l490 260v270Z" fill="#264e71"/><path d="M510 660V450h140v210Z" fill="#fff"/></svg>');
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  if (url.pathname === '/buyer/listings') {
    const exact = url.searchParams.get('bedrooms');
    const min = url.searchParams.get('bedrooms_min');
    const items = url.searchParams.get('construction_status') === 'NEW_LAUNCH' ? [] : [3, 4, 5, 6]
      .filter(n => (!exact || n === Number(exact)) && (!min || n >= Number(min)))
      .map(n => ({ ...record(n, url.searchParams.get('deal') || 'BUY', n), title: 'QA ' + n + ' bedroom apartment' }));
    res.end(JSON.stringify({ items, total: items.length, page: 1, page_size: 100 }));
  } else if (url.pathname.endsWith('/similar')) {
    res.end('[]');
  } else if (/^\/buyer\/listings\/\d+$/.test(url.pathname)) {
    if (id < 101 || id > 104) { res.writeHead(404).end('{"detail":"Not found"}'); return; }
    res.end(JSON.stringify(record(4, dealTypes[id - 101], id)));
  } else {
    res.end('{"items":[],"total":0}');
  }
}).listen(3198, '127.0.0.1');
