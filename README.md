<h1 align="center">FastDrop</h1>

<p align="center">
  <strong>Envie um arquivo pela barra de menus. A outra pessoa só precisa de um navegador.</strong><br>
  A transferência é direta por padrão, sem conta e sem enviar uma cópia para a nuvem.
</p>

<p align="center">
  <a href="#como-compartilhar">Como compartilhar</a> ·
  <a href="#quando-usar-a-nuvem">Quando usar a nuvem</a> ·
  <a href="#desenvolvimento">Rodar localmente</a>
</p>

![O painel do FastDrop compartilhando Fotos de férias.zip e o navegador do destinatário com a opção Receber via P2P](docs/fastdrop-p2p.png)

## Como compartilhar

1. **Escolha o arquivo.** Abra o FastDrop na barra de menus e arraste um arquivo para o painel ou clique em **Selecionar arquivos**. No macOS, você também pode soltar arquivos sobre o ícone do app.
2. **Envie o link.** Clique em **Compartilhar** e depois em **Copiar link**. Cada arquivo tem um link próprio. Você pode ativar a cópia automática em **Configurações → Geral**.
3. **Salve no destino.** Quem recebe abre o link completo, clica em **Receber via P2P** e, quando a transferência terminar, em **Salvar arquivo** antes de fechar a aba.

> [!IMPORTANT]
> **Mantenha o FastDrop aberto até a outra pessoa terminar.** Você pode ocultar o painel, mas não mova nem edite o arquivo durante o envio. O app lê os dados do original conforme o navegador os solicita.

### Se a transferência não começar

| O que aparece | O que fazer |
| --- | --- |
| **Você precisa de um link** | Use **Copiar link** de novo e envie o endereço inteiro, incluindo `#magnet=…`. Abrir apenas [fdrop.kore.rest/receiver](https://fdrop.kore.rest/receiver) não identifica nenhum arquivo. |
| **Sem pares** | Confirme que o destinatário clicou em **Receber via P2P**. O aviso aparece após 30 segundos sem conexão e não significa que o envio falhou. |
| **Conexão interrompida** | Após um minuto sem progresso, o receptor oferece **Tentar novamente**. Confira se o remetente continua online. Algumas redes bloqueiam WebRTC. |

O P2P não aceita arquivos vazios. Para arquivos grandes, o navegador precisa de espaço local para as partes recebidas e de memória para montar o download.

## Quando usar a nuvem

Se você precisa desligar o computador antes que a outra pessoa baixe o arquivo, ou se a rede impede a conexão direta, clique em **Nuvem** na transferência, escolha um provedor e confirme em **Enviar cópia**.

- **Se o envio der certo**, o FastDrop interrompe o P2P local, inclusive downloads em andamento. **Envie o novo link** ao destinatário. O anterior não redireciona para a nuvem.
- **Se o envio falhar**, a sessão P2P que estava ativa continua disponível.

Em **Configurações → Conexões**, você pode escolher uma **Alternativa** preferida. Isso só pré-seleciona o serviço. O FastDrop sempre pede sua confirmação antes do upload.

<details>
<summary><strong>Google Drive</strong> · conectar uma conta</summary>

1. No Google Cloud, ative a API do Google Drive, configure a tela de consentimento e crie um cliente OAuth do tipo **Aplicativo para computador**.
2. Em **Conexões → Google Drive**, informe **Client ID** e **Client secret** ou defina `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no ambiente do app.
3. Clique em **Conectar Google Drive** e autorize no navegador.

O FastDrop usa o escopo `drive.file` e protege a autorização com o cofre do sistema. O app pede acesso de leitura para qualquer pessoa com o link. Se a organização bloquear essa permissão, a cópia poderá ficar privada no Drive.

</details>

<details>
<summary><strong>S3 compatível e Supabase</strong> · configurar um bucket</summary>

Use um bucket dedicado com leitura pública. Informe região, nome do bucket e chaves S3 com acesso restrito a ele. Para S3 compatível, informe o endpoint HTTPS e verifique o suporte a `public-read`. Para Supabase, use o identificador do projeto. Se os arquivos forem servidos por outro domínio, preencha **URL pública base**.

**Testar conexão** pode gravar e excluir um pequeno objeto. Clique em **Salvar** para guardar a configuração. As chaves S3 ficam em `~/.fastdrop/config.json` sem criptografia. Não compartilhe esse arquivo.

</details>

<details>
<summary><strong>0x0.st</strong> · hospedagem pública sem conta</summary>

**Provedor Gratuito:** evite compartilhar arquivos extremamente privados. Consulte os [limites e a política de retenção do serviço](https://0x0.st/) antes de enviar uma cópia.

</details>

## Privacidade e acesso

**Qualquer pessoa com o link pode baixar o arquivo.** Para conteúdo sensível, criptografe o arquivo antes de compartilhar e envie a senha por outro canal.

- **Caminho do arquivo:** o Cloudflare Pages entrega a interface do receptor. No modo P2P, o WebTorrent usa trackers públicos para encontrar os participantes e transfere os dados via WebRTC. Os participantes e os trackers podem conhecer seu IP.
- **Conteúdo do link:** o nome do arquivo e o identificador da transferência ficam depois de `#magnet=`. O navegador não envia esse trecho na requisição HTTP. Links antigos com `?magnet=` podem aparecer nos registros do servidor.
- **Fim do envio:** **Parar**, remover o item ou sair do app encerra apenas o envio local. O histórico não reabre sessões nem apaga cópias na nuvem. Outros participantes ainda podem distribuir cópias. O total de bytes enviados soma todos os pares e não confirma que alguém salvou o arquivo.

## Desenvolvimento

Com **Node.js 24** e **npm**, execute na raiz desta versão do projeto:

```sh
npm ci
npm run dev
```

O comando inicia o Vite e o Electron. Abra o painel pelo ícone na barra de menus. Não é preciso configurar um provedor para testar o P2P.

| Comando | Resultado |
| --- | --- |
| `npm test` | Verifica links, histórico, troca para a nuvem e falhas de leitura. |
| `npx tsc --noEmit` | Verifica os tipos sem gerar arquivos. |
| `npm run build` | Compila o app desktop em `dist/`. |
| `npm run package:mac` | Gera o instalador `.dmg` no macOS. |
| `npm run build:receiver` | Compila apenas o receptor web em `build/receiver/`. |

### Testar os dois lados localmente

Em outro terminal, execute `npx vite receiver --port 5174`. Compartilhe um arquivo de teste no app e substitua **somente** `https://fdrop.kore.rest` por `http://localhost:5174` no link copiado. Preserve `/receiver#magnet=…`. Abra o link no mesmo computador, oculte o painel, baixe o arquivo e compare o conteúdo com o original. O teste ainda usa os trackers públicos.

<details>
<summary><strong>Publicar o receptor no Cloudflare Pages</strong></summary>

O projeto Pages `fastdrop` usa o repositório GitHub, com publicação manual. O comando de build é `npm run build:receiver`, a saída é `build/receiver/` e a versão do Node é `24`. Não publique `dist/`, a pasta `build/` inteira ou credenciais do desktop.

Para usar outro domínio, associe-o primeiro em **Custom domains** no Pages e confira o CNAME para o endereço `pages.dev` do projeto. Altere a origem dos links em [`src/lib/share.ts`](src/lib/share.ts) e recompile o desktop. A rota `/receiver` usa o fallback de SPA do Pages e deve abrir diretamente por HTTPS.

Se trocar os trackers, atualize também as políticas de segurança do [desktop](index.html) e do [receptor](receiver/public/_headers). Verifique uma transferência real após a publicação.

</details>

---

[FastDrop](https://github.com/korefs/fastdrop) · Licença MIT
