const questions = [
  "If we swapped lives for a day, what would you do first?",
  "Which of our inside jokes would be hardest to explain?",
  "What’s a small thing I do that makes you feel understood?",
  "If we started a food truck, what would be on the menu?",
  "What did you think of me the first time we met?",
  "What’s a place from your childhood you’d love to show me?",
  "If we had a free afternoon and twenty dollars, how would we spend it?",
  "What would the title of our first podcast episode be?",
  "What’s one thing you wish people asked you about more often?",
  "Which ordinary day together would you love to live again?",
  "What’s a skill you could teach me in fifteen minutes?",
  "What’s a little tradition we could start this month?",
  "Which song takes you back to a specific moment? What happened?",
  "What’s the funniest thing you believed as a kid?",
  "If we could wake up anywhere tomorrow, where would we get breakfast?",
  "What’s a compliment you’ve never forgotten?",
  "When you’ve had a hard day, what helps you feel cared for?",
  "What do you think we’d be surprisingly good at as a team?",
  "What’s something you’re proud of that nobody saw you do?",
  "Which fictional world would we last the longest in?",
  "What’s something about you that I’d never guess from your photos?",
  "What’s one thing you’ve changed your mind about lately?",
  "What would you put in a time capsule for us to open in five years?",
  "What’s a tiny luxury that makes your day better?",
  "What’s a story from your family that always makes you laugh?",
  "If you could borrow one of my habits, which would you pick?",
  "What’s a dream you haven’t talked about in a while?",
  "What should we try together even if we’re terrible at it?",
  "When was the last time you laughed so hard you couldn’t speak?",
  "What’s something you’re looking forward to doing with me?"
];
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const key = 'question-jar-v1';
let state = {added:[], saved:[], used:[]};
let current, timer;
function notify(message) {
  $('#notice').textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => $('#notice').textContent = '', 3500);
}
try { state = JSON.parse(localStorage.getItem(key)) || state; }
catch { notify('Storage unavailable. Changes will last until you reload.'); }
const all = () => questions.concat(state.added);
const remaining = () => all().filter(q => !state.used.includes(q));
function update(persist = true) {
  const n = remaining().length;
  $('#count').textContent = n ? n + (n === 1 ? ' question left' : ' questions left') + ' in the jar' : 'You finished the jar!';
  $('#pick span').textContent = n ? 'Pick a question' : 'Start another round';
  $('#next').textContent = n ? 'Next question' : 'New round';
  $('#save').textContent = state.saved.includes(current) ? 'Unsave' : 'Save';
  if (persist) {
    try { localStorage.setItem(key, JSON.stringify(state)); }
    catch { notify('Changes will last until you reload.'); }
  }
}
function show(view, heading) {
  $('#error').textContent = '';
  for (const id of ['draw','form','list','invite']) $('#'+id).hidden = id !== view;
  $('#heading').textContent = heading;
  if (!dialog.open) dialog.showModal();
}
function draw() {
  if (!remaining().length) state.used = [];
  const pool = remaining();
  current = pool[Math.floor(Math.random() * pool.length)];
  state.used.push(current);
  $('#prompt').textContent = current;
  update();
  show('draw','For both of you');
}
$('#pick').onclick = $('#jar').onclick = $('#next').onclick = draw;
$('#close').onclick = () => dialog.close();
$('#save').onclick = () => {
  if (state.saved.includes(current)) state.saved = state.saved.filter(q => q !== current);
  else state.saved.push(current);
  saveFavorites();
};
function saveFavorites() {
  if (!location.hash.startsWith('#jar=')) return update();
  $('#save').textContent = state.saved.includes(current) ? 'Unsave' : 'Save';
  try { localStorage.setItem(key, JSON.stringify(state)); } catch { $('#error').textContent = 'Could not save in this browser.'; }
}
$('#saved').onclick = function renderSaved() {
  const list = $('#list');
  list.replaceChildren();
  if (!state.saved.length) list.textContent = 'Pick a question and tap Save to keep it here.';
  for (const q of state.saved) {
    const item = document.createElement('article');
    item.textContent = q;
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.onclick = () => {
      state.saved = state.saved.filter(value => value !== q);
      saveFavorites();
      renderSaved();
    };
    item.append(remove);
    list.append(item);
  }
  show('list','Saved questions');
};
const input = $('textarea');
$('#add').onclick = () => {show('form','Add a question'); input.focus();};
input.oninput = () => input.setCustomValidity('');
$('#form').onsubmit = event => {
  event.preventDefault();
  const q = input.value.trim();
  if (!q || all().some(value => value.toLowerCase() === q.toLowerCase())) {
    input.setCustomValidity(q ? 'That question is already in the jar.' : 'Write your question first.');
    input.reportValidity();
    return;
  }
  state.added.push(q);
  input.value = '';
  dialog.close();
  update();
  notify('Question added to the jar');
};
update(false);
