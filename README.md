# FastDrop

Utilitário de barra de menus para enviar arquivos do computador a um navegador via WebTorrent. O receptor em `https://fdrop.kore.rest/receiver` é uma aplicação estática separada. No fluxo P2P, o Cloudflare Pages serve a interface; o arquivo não é enviado ao Pages.

## Compartilhar

1. Arraste um arquivo para o painel ou para o ícone da barra de menus (macOS), ou use **Selecionar arquivos**. Clique em **Compartilhar**. Cada arquivo gera um link independente.
2. Copie o link e envie ao destinatário. Deixe o FastDrop em execução e não mova nem edite o arquivo. Ocultar a janela não interrompe o envio. O destinatário escolhe **Receber via P2P** e, ao terminar, **Salvar arquivo**.
3. **Parar**, remover da lista ou sair encerra o envio local. O histórico não reabre sessões. Os bytes enviados são agregados entre os pares e não confirmam que alguém salvou o arquivo. Outros participantes podem continuar distribuindo cópias.

Qualquer pessoa com o link pode baixar. A conexão pode revelar o IP aos pares e aos trackers públicos. Criptografe arquivos sensíveis antes de compartilhar. O app usa `#magnet=` para manter os dados do link fora das requisições HTTP. O receptor também aceita `?magnet=` por compatibilidade; esse formato pode aparecer nos logs do servidor. Não há servidor TURN próprio. Algumas redes bloqueiam WebRTC. O receptor precisa de espaço local para as partes e memória para montar o download; arquivos grandes podem exceder os limites do navegador. Arquivos vazios não são aceitos pelo P2P.

## Alternativas

Em **Configurações → Conexões**, configure um serviço e, se desejar, selecione a alternativa preferida. Clique em **Nuvem** na transferência e confirme o envio. Não há envio automático por falta de pares. Se o upload funcionar, o app interrompe o envio local e gera **outro link**. Compartilhe o novo link. Remover o item do histórico não remove a cópia remota.

- **Google Drive:** ative a API Drive no Google Cloud, configure a tela de consentimento, crie credenciais OAuth do tipo **Aplicativo para computador** e conecte pelo navegador. Use os campos do app ou `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`. O acesso `drive.file` permite gerenciar arquivos criados pelo FastDrop. A conta autorizada é protegida pelo cofre do sistema. O upload cria permissão de leitura para qualquer pessoa com o link. Se a organização bloquear a permissão, a cópia poderá ficar privada no Drive.
- **S3 compatível e Supabase:** informe região, bucket e chaves restritas ao bucket. Use endpoint HTTPS ou referência do projeto. Informe a URL base se o endereço público for diferente. Use bucket público e, no S3 genérico, suporte a `public-read`. Testar pode gravar e excluir um pequeno objeto de teste. As chaves S3 ficam na configuração local `~/.fastdrop/config.json`.
- **0x0.st:** provedor gratuito, sem conta. Evite arquivos extremamente privados. Consulte limites, disponibilidade e retenção do serviço antes de usar.

## Desenvolvimento

Node.js 24 e npm. Use `npm ci`, `npm run dev`, `npm test` e `npx tsc --noEmit`. `npm run build` compila o painel e o Electron; `npm run package:mac` gera o pacote macOS. O envio utiliza o WebRTC do Chromium e lê o arquivo por partes. A pasta `dist` é exclusiva do desktop.

## Cloudflare Pages

Execute `npm run build:receiver`. Publique **apenas** `build/receiver` em um projeto Pages com Node 24. Para Direct Upload, use `npx wrangler pages deploy build/receiver --project-name <projeto>` em uma sessão autenticada. Em **Custom domains**, associe `fdrop.kore.rest` ao projeto e confirme o CNAME apontando para o subdomínio `pages.dev` atribuído. Não basta criar o CNAME isoladamente. Confira HTTPS em `/receiver`, que usa o fallback SPA do Pages, inclusive em acesso direto. Não adicione credenciais do desktop ao build web.

Para validar, transfira um arquivo de teste com o painel oculto, compare os bytes, interrompa o envio e verifique uma segunda tentativa. Atualize os trackers em `src/lib/share.ts`, `receiver/public/_headers` e `index.html` em conjunto.

Licença MIT.
