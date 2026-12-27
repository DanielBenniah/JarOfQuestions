// Keep the starter jar usable when index.html is opened without a server.
if (location.protocol !== 'file:') setupSharing();

async function setupSharing() {
  const local = ['localhost','127.0.0.1'].includes(location.hostname);
  const token = new URLSearchParams(location.hash.slice(1)).get('jar');
  const share = $('#share');
  const storageKey = 'jar-links-v1';
  const url = id => new URL('./', location.href).href + '#jar=' + id;
  let links, snapshot, busy = false;
  try { links = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  window.addEventListener('hashchange', () => location.reload());

  async function api(action, body = {}) {
    const endpoint = local ? '/api/' + action : 'https://bqnxbnhhlzyfwycrybgr.supabase.co/rest/v1/rpc/question_jar';
    const auth = local ? {Authorization:'Bearer '+(token || '')} : {apikey:'sb_publishable_uK9UtmUljDIEoviiGHETwQ_VeeRPqYp'};
    const payload = local ? body : {
      operation:action, access_token:token, prompt:body.question ?? null,
      expected:body.revision ?? null, restart:body.restart === true
    };
    const response = await fetch(endpoint, {
      method:'POST', headers:{'Content-Type':'application/json',...auth},
      body:JSON.stringify(payload),referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)
    });
    const result = await response.json();
    if (!response.ok || result.error) throw Error(result.error || 'Could not reach the jar.');
    if (!local && result.role === 'Daniel') {
      const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode('invite:'+token));
      result.guest = Array.from(new Uint8Array(bytes), b=>b.toString(16).padStart(2,'0')).join('');
    }
    return result;
  }
  if (!token) {
    if (!local) return;
    share.hidden = false;
    if (links) share.textContent = 'Open shared jar';
    share.onclick = async () => {
      share.disabled = true;
      try {
        if (!links) {
          const created = await api('create');
          localStorage.setItem(storageKey,JSON.stringify(created));
          links = created;
        }
        location.href = url(links.host);
      } catch (err) { notify(err.message); share.disabled = false; }
    };
    return;
  }

  document.body.classList.add('shared');
  $('#single').hidden = !local;
  if (!local) $('#invite p:nth-of-type(2)').textContent = 'Keep the address in your own browser private. It controls the draw.';
  $('#count').textContent = 'Connecting…';
  $('main p').textContent = 'Your shared jar';
  $('#form p').textContent = 'Your question stays hidden until it’s drawn.';
  const controls = [$('#pick'), $('#jar'), $('#next'), $('#add'), $('#form button')];
  function lock(value) {
    busy = value;
    controls.forEach(button => button.disabled = value);
  }
  lock(true);
  const host = () => snapshot.role === 'Daniel';
  function reveal() {
    current = snapshot.current;
    $('#prompt').textContent = current;
    $('#save').textContent = state.saved.includes(current) ? 'Unsave' : 'Save';
    $('#next').hidden = !host();
    $('#next').textContent = snapshot.drawn === snapshot.total ? 'New round' : 'Next question';
    show('draw','For both of you');
  }
  function render(data) {
    const changed = snapshot && snapshot.revision !== data.revision;
    snapshot = data;
    const left = data.total - data.drawn;
    $('main p').textContent = 'Daniel · ' + data.daniel + ' added     /     Ivanna · ' + data.ivanna + ' added';
    $('#count').textContent = data.current ? left + (left === 1 ? ' question left' : ' questions left') :
      host() ? 'Only you can start the draw.' : 'Daniel will start the draw when you’re together.';
    const label = data.current ? 'View current question' : host() && data.total ? 'Start the draw' : 'Add a question';
    $('#pick span').textContent = label;
    $('#jar').setAttribute('aria-label',label);
    share.hidden = !host() || (!data.guest && links?.host !== token);
    share.textContent = 'Invite Ivanna';
    if (changed && data.current && (!dialog.open || !$('#draw').hidden)) reveal();
  }
  share.onclick = () => {
    $('#link').value = url(snapshot.guest || links.guest);
    $('#copy').textContent = 'Copy invite link';
    show('invite','Invite Ivanna');
  };
  $('#copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('#link').value);
      $('#copy').textContent = 'Copied!';
    } catch { $('#link').select(); $('#error').textContent = 'Copy the selected link.'; }
  };
  async function change(action, body) {
    if (busy) return;
    lock(true);
    try {
      render(await api(action,body));
      if (action === 'add') {
        input.value = '';
        dialog.close();
        notify('Question added to the shared jar');
      }
    } catch (err) {
      if (dialog.open) $('#error').textContent = err.message;
      else notify(err.message);
    } finally { lock(false); }
  }
  $('#form').onsubmit = event => {
    event.preventDefault();
    change('add',{question:input.value.trim()});
  };
  $('#next').onclick = () => change('draw',{revision:snapshot.revision,restart:snapshot.drawn === snapshot.total});
  $('#pick').onclick = $('#jar').onclick = () => {
    if (snapshot.current) reveal();
    else if (host() && snapshot.total) $('#next').click();
    else $('#add').click();
  };

  async function refresh() {
    if (document.hidden || (snapshot && busy)) return;
    const old = snapshot;
    try {
      const data = await api('state');
      if (old !== snapshot || (snapshot && busy)) return;
      render(data);
      lock(false);
    } catch (err) {
      $('#count').textContent = err.message + ' Retrying…';
    }
  }
  await refresh();
  setInterval(refresh,local ? 3000 : 10000);
  document.addEventListener('visibilitychange',refresh);
}
