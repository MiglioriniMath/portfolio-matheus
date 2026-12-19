# Editor local da biblioteca
Abra "Abrir editor.bat". O editor usa Node.js e Git instalados neste computador.
1. Cadastre a referência, título, capa de uso autorizado, formato, objetivo, link e análise.
2. Salve. A prévia local mostra apenas as referências publicáveis. Rascunhos ficam no arquivo local ignorado pelo Git.
3. Clique em Publicar no site. O editor cria um commit apenas de clientes/referencias.json e envia para main usando a credencial do Git já configurada.
4. Aguarde a implantação automática do Cloudflare Pages. A biblioteca permanece acessível pelo endereço direto; a tela de entrada em manutenção foi preservada.
Caso o GitHub solicite autenticação ou haja commits concorrentes, sincronize o repositório pelo Git/GitHub Desktop antes de tentar novamente. Não cadastre dados confidenciais: o site e seu repositório são públicos.

## Importação rápida e personalização
Cole um link público do Instagram, TikTok ou YouTube em Adicionar pelo link. A importação busca metadados e miniatura quando disponíveis, prepara a visualização e gera orientações de adaptação; o botão Salvar referência permite revisar. Para análise por IA, opcionalmente informe uma chave Groq na sessão local. A chave não é persistida; a IA lê apenas o texto público disponível, não o vídeo.
Em Personalização de recomendações, cadastre o nome interno, temas, objetivos e formatos, copie o link e publique. Somente o ID opaco e os IDs de referências recomendadas são enviados ao site em clientes/recomendacoes.json; nomes e critérios ficam locais em perfis-locais.json. Não é uma autenticação de cliente.
