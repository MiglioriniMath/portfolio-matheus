// Botão Mostrar/Ocultar dentro dos campos de senha.
for (const campo of document.querySelectorAll('input[type=password]')) {
  const caixa = document.createElement('span'), b = document.createElement('button');
  caixa.className = 'senha';
  b.type = 'button';
  b.textContent = 'Mostrar';
  b.setAttribute('aria-label', 'Mostrar senha');
  b.onclick = () => {
    const ver = campo.type === 'password';
    campo.type = ver ? 'text' : 'password';
    b.textContent = ver ? 'Ocultar' : 'Mostrar';
    b.setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha');
  };
  campo.replaceWith(caixa);
  caixa.append(campo, b);
}
