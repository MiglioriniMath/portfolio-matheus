# Editor local da biblioteca
Abra "Abrir editor.bat". O editor usa Node.js e Git instalados neste computador.
1. Cadastre a referência, título, capa de uso autorizado, formato, objetivo, link e análise.
2. Salve. A prévia local mostra apenas as referências publicáveis. Rascunhos ficam no arquivo local ignorado pelo Git.
3. Clique em Publicar no site. O editor cria um commit apenas de clientes/referencias.json e envia para main usando a credencial do Git já configurada.
4. Aguarde a implantação automática do Cloudflare Pages. A biblioteca permanece acessível pelo endereço direto; a tela de entrada em manutenção foi preservada.
Caso o GitHub solicite autenticação ou haja commits concorrentes, sincronize o repositório pelo Git/GitHub Desktop antes de tentar novamente. Não cadastre dados confidenciais: o site e seu repositório são públicos.

## Importação rápida e personalização
Cole um link público do Instagram, TikTok ou YouTube em Adicionar pelo link. A importação busca metadados e miniatura quando disponíveis e abre um rascunho com os três campos de texto vazios. Você escreve os textos e usa Revisar com IA em cada um, podendo aceitar ou rejeitar a versão proposta. A revisão usa o binding STUDIO_AI (Cloudflare Workers AI), sem chave adicional. A referência só é publicada depois de salvá-la como Publicado e clicar em Publicar no site.
Em Personalização de recomendações, cadastre o nome interno, temas, objetivos e formatos, copie o link e publique. Somente o ID opaco e os IDs de referências recomendadas são enviados ao site em clientes/recomendacoes.json; nomes e critérios ficam locais em perfis-locais.json. Não é uma autenticação de cliente.

## Contas de clientes e Radar privado
A área individual utiliza Cloudflare Pages Functions e o banco D1. **Não armazene entregas, e-mails de clientes ou chaves no GitHub.** A curadoria aberta continua disponível; o radar público /radar/ permanece independente.

Configuração única no Cloudflare: crie um banco D1 (por exemplo studio-criativo), abra o projeto Pages deste domínio, em Settings > Bindings adicione D1 com nome STUDIO_DB, e em Variables and Secrets adicione o segredo STUDIO_ADMIN_KEY (valor copiado pelo botão local do editor Contas e Radares). Redeploy da produção. No editor local, clique em Inicializar banco para criar tabelas. Não compartilhe a chave administrativa em mensagens ou documentos. A chave local fica em studio-admin/.admin-key, ignorada pelo Git, e deve ser guardada em backup privado. Se o segredo for rotacionado, a chave local deve ser atualizada junto.

Em Contas e Radares, cadastre cliente e e-mail, configure palavras-chave, objetivos e formatos. Ao salvar uma conta nova, o código aleatório aparece uma vez; compartilhe-o individualmente. A pessoa entra em https://matheusmigliorini.com.br/clientes/login. Para substituir o código use Gerar novo código (encerra sessões anteriores). O Radar é a entrega original: título, data, texto, PDF até 8 MB ou link privado previamente entregue. O PDF fica no banco D1 e só é servido à sessão da conta proprietária. O editor não cria automaticamente uma avaliação nem publica o arquivo no GitHub. Não use um link com compartilhamento público se a entrega deve ser privada.

Teste local: API executada com SQLite em memória, sem dados reais, simulando duas contas, códigos incorretos, PDF isolado, recomendações e rotação do código. Requer validação de produção após configurar D1.

Em Direcionar referência, escolha os clientes específicos para uma entrega privada. As referências selecionadas são sincronizadas ao D1 quando você publica, nunca adicionadas ao JSON público. Sem seleção, a referência vai para a biblioteca aberta. Use apenas contas reais cadastradas no painel Contas e Radares.
