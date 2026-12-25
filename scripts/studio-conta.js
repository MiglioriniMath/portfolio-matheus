// Página da conta: dados, troca de senha e saída.
(async () => {
  const post = async (rota, corpo) => {
    const r = await fetch('/api/studio/' + rota, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(j.error || 'Não foi possível salvar. Tente de novo.');
  };
  const conta = await window.studioAccount;
  if (!conta) { location.replace('login.html?next=conta'); return; }
  const perfil = document.querySelector('#form-perfil'), senha = document.querySelector('#form-senha');
  for (const k of ['name', 'brand', 'whatsapp', 'email']) perfil.elements[k].value = conta[k] || '';
  perfil.elements.interest.value = conta.interest || 'outro';
  senha.elements.username.value = conta.email;
  document.querySelector('#conta').hidden = false;

  const ligar = (form, rota, ok, depois) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = form.querySelector('[type=submit]'), aviso = form.querySelector('.aviso');
    b.disabled = true; aviso.textContent = '';
    try { await post(rota, Object.fromEntries(new FormData(form))); aviso.className = 'aviso'; aviso.textContent = ok; depois?.(); }
    catch (err) { aviso.className = 'aviso erro'; aviso.textContent = err.message; }
    b.disabled = false;
  });
  ligar(perfil, 'profile', 'Dados salvos.');
  ligar(senha, 'password', 'Senha trocada. Os outros aparelhos foram desconectados.', () => { senha.elements.current.value = senha.elements.next.value = ''; });
  document.querySelector('#sair').onclick = async () => {
    try { await post('logout'); location.href = 'login.html'; } catch { alert('Não foi possível sair. Tente novamente.'); }
  };
})();
