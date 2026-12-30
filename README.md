# MIA · Prefeitura Única

Frontend independente da MatrixIA com login, troca de senha no primeiro acesso, mesa da MIA e Governança. A visita guiada usa exemplos locais e dispensa login. A operação autenticada depende do Supabase da Prefeitura Única e do serviço pu-governanca. As permissões são decididas no servidor.

## Desenvolvimento

Use Node 24 e npm. Execute `npm install` e `npm test`. O teste compila o frontend e verifica a interface com dados sintéticos, sem validar sessões reais. Para desenvolvimento, use `npx vite web`. A origem local pode não estar habilitada para chamadas autenticadas.

## Publicação

Configure o GitHub Pages para publicar a pasta /docs da branch main. Após editar web, rode npm test e envie também os arquivos gerados em docs. Os caminhos são relativos para funcionar em /MIA/. O arquivo web/.env.production contém somente a chave publicável do cliente. Nunca inclua segredos, senhas ou dados municipais no repositório.
