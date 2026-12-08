(function () {
  'use strict';
  var activeProfile = null, initialized = false, followState = false, followBusy = false, followReady = false;
  function el(tag, className, text) { var n = document.createElement(tag); if (className) n.className = className; if (text != null) n.textContent = text; return n; }
  function safeImage(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    var source = value.trim();
    // Dashboard uploads can be stored inline when object storage is unavailable.
    // Permit raster image data only; never inline SVG or HTML.
    if (/^data:image\/(?:jpeg|png|gif|webp|avif);base64,[a-z0-9+/=\r\n]+$/i.test(source)) return source;
    try { var u = new URL(source, location.href); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch (_) { return ''; }
  }
  function token() { try { return window.GearshAuth ? window.GearshAuth.getToken() : localStorage.getItem('gearsh_token'); } catch (_) { return ''; } }
  function headers() { var t = token(); return t ? { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' }; }
  function feedback(text, signIn) {
    var n = document.getElementById('profile-feedback'); n.replaceChildren(); n.appendChild(document.createTextNode(text));
    if (signIn) { var a = el('a', '', 'Sign in'); a.href = '/auth.html'; n.appendChild(document.createTextNode(' ')); n.appendChild(a); }
  }
  function followUrl() { return '/api/artists/' + encodeURIComponent(activeProfile.username || activeProfile.artist_id) + '/follow'; }
  function setFollow(d) {
    followState = !!d.is_following;
    var b = document.getElementById('profile-follow'); b.textContent = followState ? 'Following' : '+ Follow'; b.setAttribute('aria-pressed', String(followState));
    var count = Number(d.follower_count);
    if (Number.isFinite(count) && count >= 0) { document.getElementById('profile-followers-count').textContent = count.toLocaleString(); document.getElementById('profile-followers').hidden = false; }
  }
  async function loadFollow() {
    try { var r = await fetch(followUrl(), { headers: headers() }); var j = await r.json(); if (r.ok && j.success) { setFollow(j.data); followReady = true; } } catch (_) { /* Counts stay hidden until confirmed by the API. */ }
  }
  async function toggleFollow() {
    if (followBusy) return;
    if (!token()) { feedback('Sign in to follow this creative and see their updates.', true); return; }
    if (!followReady) { feedback('Follow status is unavailable. Please try again shortly.'); await loadFollow(); return; }
    var b = document.getElementById('profile-follow'); followBusy = true; b.disabled = true; b.textContent = 'Updating…';
    try {
      var r = await fetch(followUrl(), { method: 'POST', headers: headers(), body: JSON.stringify({ action: followState ? 'unfollow' : 'follow' }) });
      var j = await r.json(); if (r.status === 401) { feedback('Your session has expired. Sign in to follow this creative.', true); return; }
      if (!r.ok || !j.success) throw new Error(j.error || 'Could not update follow.'); setFollow(j.data); feedback(followState ? 'You are following this creative.' : 'You have unfollowed this creative.');
    } catch (e) { feedback(e.message || 'Could not update follow. Please try again.'); }
    finally { followBusy = false; b.disabled = false; b.textContent = followState ? 'Following' : '+ Follow'; }
  }
  function init() {
    if (initialized) return; initialized = true;
    var hero = document.querySelector('.profile-hero'), name = document.getElementById('name'), line = el('div', 'profile-name-line');
    name.before(line); line.appendChild(name); var badge = el('span', 'profile-verified', '✦'); badge.id = 'profile-verified'; badge.hidden = true; badge.setAttribute('aria-label', 'Verified creative'); badge.title = 'Verified creative'; line.appendChild(badge);
    var stats = el('div', 'profile-stats'); stats.innerHTML = '<div class="profile-stat" id="profile-followers" hidden><strong id="profile-followers-count"></strong><span>Followers</span></div><div class="profile-stat"><strong id="profile-services-count">0</strong><span>Services</span></div><div class="profile-stat"><strong id="profile-work-count">0</strong><span>Work</span></div>';
    var actions = document.querySelector('.hero-actions'); actions.before(stats);
    var follow = el('button', 'btn btn-secondary', '+ Follow'); follow.id = 'profile-follow'; follow.type = 'button'; follow.setAttribute('aria-pressed', 'false'); follow.onclick = toggleFollow; actions.prepend(follow);
    var book = actions.querySelector('a'); book.textContent = 'Book';
    var share = document.getElementById('share'); share.setAttribute('aria-label', 'Share profile'); share.title = 'Share profile'; share.innerHTML = '<span aria-hidden="true" style="font-size:22px">↗</span><span class="share-label">Share</span>'; 
    share.onclick=async function(){try{if(navigator.share){await navigator.share({title:document.title,url:location.href});}else if(navigator.clipboard){await navigator.clipboard.writeText(location.href);feedback('Profile link copied.');}else{feedback('Copy the page address to share this profile.');}}catch(e){if(e.name!=='AbortError')feedback('Could not share the profile. You can copy the page address.');}};
    var message = el('p', 'profile-feedback'); message.id = 'profile-feedback'; message.setAttribute('role', 'status'); actions.after(message);
    var nav = el('nav', 'profile-subnav'); nav.setAttribute('aria-label', 'Profile sections'); [['work','My work'],['services','Services'],['about','About'],['book','Booking']].forEach(function(x){var a=el('a','',x[1]);a.href='#'+x[0];nav.appendChild(a);});hero.after(nav);
    var work = document.getElementById('work'); nav.after(work); document.getElementById('services').after(document.getElementById('about')); work.querySelector('h2').textContent = 'My work';
    var dialog = el('dialog', 'profile-lightbox'); dialog.id = 'profile-lightbox'; dialog.setAttribute('aria-label', 'Portfolio image'); dialog.innerHTML='<div class="profile-lightbox-top"><span id="profile-lightbox-label">Selected work</span><button type="button">Close</button></div><img alt="">'; document.body.appendChild(dialog); dialog.querySelector('button').onclick=function(){dialog.close();};dialog.onclick=function(e){if(e.target===dialog)dialog.close();};
  }
  function limitWords(value, limit) {
    var words = String(value || '').trim().split(/\s+/).filter(Boolean);
    return { text: words.slice(0, limit).join(' ') + (words.length > limit ? '…' : ''), truncated: words.length > limit };
  }
  function renderBio(value) {
    var full = String(value || '').trim(), intro = limitWords(full, 30), about = limitWords(full, 120);
    if (intro.text.length > 180) { var cut = intro.text.slice(0, 180), boundary = cut.lastIndexOf(' '); intro.text = (boundary > 0 ? cut.slice(0, boundary) : cut) + '…'; intro.truncated = true; }
    document.getElementById('bio').textContent = intro.text;
    var jump = document.getElementById('profile-bio-more');
    if (!jump) { jump = el('a', 'profile-bio-more', 'Read full bio'); jump.id = 'profile-bio-more'; jump.href = '#about'; document.getElementById('bio').after(jump); }
    jump.hidden = !intro.truncated;
    var copy = document.getElementById('about-copy'); copy.textContent = about.text || 'Explore this creative professional and the services available through Gearsh.';
    var toggle = document.getElementById('profile-about-toggle');
    if (!toggle) { toggle = el('button', 'profile-bio-more', 'Read more'); toggle.id = 'profile-about-toggle'; toggle.type = 'button'; toggle.setAttribute('aria-controls', 'about-copy'); copy.after(toggle); }
    toggle.hidden = !about.truncated; toggle.textContent = 'Read more'; toggle.setAttribute('aria-expanded', 'false');
    toggle.onclick = function () {
      var expanded = toggle.getAttribute('aria-expanded') === 'true';
      copy.textContent = expanded ? about.text : full;
      toggle.textContent = expanded ? 'Read more' : 'Show less'; toggle.setAttribute('aria-expanded', String(!expanded));
    };
  }
  // Music is opt-in: no SoundCloud requests before the visitor clicks.
  function renderMusic(d) {
    var old = document.getElementById('music'); if (old) old.remove();
    var oldLink = document.getElementById('profile-music-link'); if (oldLink) oldLink.remove();
    var config = d.social_links && d.social_links.music_portfolio;
    var raw = config ? (config.enabled && config.provider === 'soundcloud' ? config.source_url : null) : d.social_links && d.social_links.soundcloud;
    if (!config && !raw && d.username === 'hvdini_mxgic' && !d.is_demo) raw = 'https://soundcloud.com/hvdini-mxgic';
    var editor = document.getElementById('music-editor'); if (editor) editor.remove();
    if (token() && d.username && !d.is_demo) {
      var endpoint = '/api/music-portfolio?artist=' + encodeURIComponent(d.username);
      fetch(endpoint,{headers:headers()}).then(function(r){if(!r.ok)throw Error();return r.json();}).then(function(j){
        if (!j.success || activeProfile !== d) return;
        var panel = el('section','section'); panel.id='music-editor';
        panel.appendChild(el('h2','','Manage music'));
        var label = el('label','','SoundCloud URL'); label.htmlFor='music-source';
        var input = el('input'); input.id='music-source'; input.type='url'; input.value=raw||''; input.style.maxWidth='100%';
        var field=el('div','field'); field.append(label,input); panel.appendChild(field);
        var save=el('button','btn btn-secondary','Save music'), remove=el('button','btn btn-secondary','Remove music');
        save.type=remove.type='button'; panel.append(save,remove);
        var msg=el('p','section-copy'); msg.setAttribute('role','status'); panel.appendChild(msg);
        async function update(enabled){
          save.disabled=remove.disabled=true;
          try {
            var res=await fetch(endpoint,{method:'PATCH',headers:headers(),body:JSON.stringify({enabled:enabled,provider:'soundcloud',source_url:input.value})});
            var result=await res.json(); if(!res.ok||!result.success)throw Error();
            d.social_links=Object.assign({},d.social_links,{music_portfolio:result.data}); renderMusic(d);
          } catch(_) {msg.textContent='Could not save music. Check the URL and try again.';save.disabled=remove.disabled=false;}
        }
        save.onclick=function(){update(true);};remove.onclick=function(){update(false);};
        document.getElementById('work').after(panel);
      }).catch(function(){});
    }
    var source;
    try {
      source = new URL(raw);
      if (source.origin !== 'https://soundcloud.com' || source.username || source.password || !/^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+){0,2}\/?$/i.test(source.pathname)) return;
      source.search = ''; source.hash = '';
    } catch (_) { return; }
    var nav = document.querySelector('.profile-subnav'), work = document.getElementById('work');
    var link = el('a', '', 'Music'); link.id = 'profile-music-link'; link.href = '#music'; nav.firstElementChild.after(link);
    var section = el('section', 'section'); section.id = 'music';
    section.appendChild(el('h2', '', 'Music'));
    section.appendChild(el('p', 'section-copy', 'Listen to music from this creative on SoundCloud. Loading the player connects your browser to SoundCloud, which may collect data.'));
    // Featured release belongs only to the registered pilot artist and is hidden on opt-out.
    if (d.username === 'hvdini_mxgic' && !d.is_demo && source.pathname.replace(/\/$/,'') === '/hvdini-mxgic') {
      var featured = el('div','section-copy'); featured.style.maxWidth='100%'; featured.style.marginBottom='24px';
      featured.appendChild(el('h3','','Featured track'));
      featured.appendChild(el('p','','aopotseselo. — Hvdini Mxgic'));
      var play = el('button','btn btn-secondary','Load featured track'); play.type='button'; featured.appendChild(play);
      var attribution = el('p','section-copy');
      var artistLink = el('a','','Hvdini Mxgic'); artistLink.href='https://soundcloud.com/hvdini-mxgic';
      var trackLink = el('a','','aopotseselo.'); trackLink.href='https://soundcloud.com/hvdini-mxgic/aopotse-selo';
      [artistLink,trackLink].forEach(function(a){a.target='_blank';a.rel='noopener noreferrer';});
      attribution.append(artistLink,document.createTextNode(' · '),trackLink); featured.appendChild(attribution);
      play.onclick=function(){
        var frame=el('iframe'); frame.title='aopotseselo. — Hvdini Mxgic on SoundCloud'; frame.width='100%'; frame.height='166'; frame.style.border='0'; frame.style.display='block'; frame.setAttribute('scrolling','no'); frame.loading='lazy'; frame.referrerPolicy='no-referrer'; frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups'); frame.setAttribute('allow','autoplay; encrypted-media');
        frame.src='https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/soundcloud%253Atracks%253A2382729264&color=%2300bfff&auto_play=false&hide_related=false&show_comments=true&show_user=true&show_reposts=false&show_teaser=true';
        play.replaceWith(frame);
      };
      section.appendChild(featured);
      section.appendChild(el('h3','','Full catalogue'));
    }
    var load = el('button', 'btn btn-secondary', 'Load SoundCloud player'); load.type = 'button'; section.appendChild(load);
    var external = el('a', 'btn btn-secondary', 'Open on SoundCloud'); external.href = source.href; external.target = '_blank'; external.rel = 'noopener noreferrer'; section.appendChild(external);
    var status = el('p', 'section-copy'); status.setAttribute('role','status'); section.appendChild(status);
    load.onclick = async function () {
      load.disabled = true; status.textContent = 'Loading music…';
      try {
        var response = await fetch('/api/music-oembed?url=' + encodeURIComponent(source.href));
        if (!response.ok) throw Error('Unavailable');
        var data = await response.json(), player = new URL(data.player);
        if (player.origin !== 'https://w.soundcloud.com' || player.pathname !== '/player/' || player.username || player.password) throw Error('Invalid player');
        player.searchParams.set('auto_play','false'); player.searchParams.set('color','#00bfff');
        var frame = el('iframe'); frame.title = 'SoundCloud music player'; frame.width = '100%'; frame.height = '450'; frame.loading = 'lazy'; frame.style.border = '0'; frame.style.display = 'block'; frame.style.marginTop = '16px'; frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups'); frame.referrerPolicy = 'no-referrer'; frame.src = player.href; section.appendChild(frame);
        status.textContent = 'If playback is unavailable, open the catalogue on SoundCloud.'; load.hidden = true;
      } catch (_) { status.textContent = 'Player unavailable. Open the catalogue on SoundCloud or try again.'; load.disabled = false; }
    };
    work.after(section);
  }
  function render(d) {
    init(); activeProfile = d; followReady = false;
    renderBio(d.bio);
    document.getElementById('profile-verified').hidden = !d.is_verified || !!d.is_demo;
    var photo = document.getElementById('photo');
    if (window.GearshUI) {
      photo.setAttribute('data-portrait-name', d.name || 'Creative');
      photo.setAttribute('data-portrait-category', d.category || 'Creative profile');
      photo.onerror = function(){ GearshUI.applyPortraitFallback(photo); };
      if (GearshUI.isPlaceholderImage(d.image)) GearshUI.applyPortraitFallback(photo);
    }
    var services = d.services || [], portfolio = (d.portfolio_urls || []).map(safeImage).filter(Boolean);
    document.getElementById('profile-services-count').textContent = services.length;
    document.getElementById('profile-services-count').nextElementSibling.textContent = services.length===1?'Service':'Services';
    document.getElementById('profile-work-count').textContent = portfolio.length;
    var work = document.getElementById('work'), grid = document.getElementById('work-grid'); work.hidden = false; grid.replaceChildren();
    if (!portfolio.length) { var empty = el('p','work-empty','No portfolio work shared yet. Explore the services below.'); empty.style.gridColumn='1 / -1'; grid.appendChild(empty); }
    portfolio.forEach(function(url,index){var b=el('button','work-tile');b.type='button';b.setAttribute('aria-label','View work '+(index+1));var img=el('img');img.src=url;img.alt=(d.name||'Creative')+' · work '+(index+1);img.loading='lazy';b.appendChild(img);b.onclick=function(){var dialog=document.getElementById('profile-lightbox');dialog.querySelector('img').src=url;dialog.querySelector('img').alt=img.alt;document.getElementById('profile-lightbox-label').textContent='Work '+(index+1)+' of '+portfolio.length;dialog.showModal();};grid.appendChild(b);});
    var reviews = d.reviews || [], list = document.getElementById('reviews-list'); list.replaceChildren();document.getElementById('reviews').hidden=!reviews.length;
    reviews.forEach(function(r){var card=el('article','profile-review');card.appendChild(el('strong','',r.reviewer_name||'Client'));if(r.rating!=null)card.appendChild(el('p','',Number(r.rating)+' / 5'));if(r.comment)card.appendChild(el('p','',r.comment));list.appendChild(card);});
    var date=document.getElementById('event-date'),now=new Date();date.min=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
    renderMusic(d);
    loadFollow();
  }
  window.addEventListener('gearsh:profile',function(e){render(e.detail);});
  if(window.GearshProfileData)render(window.GearshProfileData);
})();
