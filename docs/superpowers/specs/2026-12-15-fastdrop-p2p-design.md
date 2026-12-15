# FastDrop: envio P2P e receptor em fdrop.kore.rest

## Objetivo e escolhas

Compartilhar pelo app de barra de menus e receber no navegador, sem conta, instalação ou cópia obrigatória do arquivo na nuvem. O usuário escolheu um receptor próprio publicado no Cloudflare Pages em `fdrop.kore.rest`, na zona existente `kore.rest`. Reutilizar o receptor externo do P2PFileShare reduziria o trabalho de publicação, mas entregaria o link e a experiência a um terceiro. A página própria exige manter o build web e o domínio, mas permite controlar a interface e os parâmetros aceitos.

## Experiência proposta

- Manter o painel compacto do Electron. Tema escuro, textos em português, ação principal para arrastar ou selecionar arquivos e lista de transferências com status, velocidade de envio, pares conectados, copiar link e parar. Preservar bandeja, histórico, notificações, cópia automática, início com o sistema e atualizações. Separar preferências gerais e conexões, revelando os campos de cada serviço sob demanda.
- Cada arquivo começa por WebTorrent após a ação de compartilhar. Preparar o arquivo, gerar um link, aguardar pares e transmitir são estados distintos. Não simular progresso nem considerar um link pronto como download concluído. Ocultar a janela mantém o compartilhamento; parar, remover ou sair encerra o envio local. No próximo início, o histórico não anuncia sessões encerradas como disponíveis. Outros pares podem continuar distribuindo cópias.
- O link proposto é `https://fdrop.kore.rest/receiver#magnet=<magnet codificado>`: o fragmento não é enviado ao servidor HTTP. Aceitar também `?magnet=` como no exemplo. A página responsiva identifica o arquivo, informa que o remetente deve ficar online e inicia a conexão por ação explícita. Mostrar progresso real de recepção, velocidade, ação de salvar, cancelamento e nova tentativa. Sem link ou com link inválido, orientar o visitante sem iniciar conexões.
- WebTorrent sobre WebRTC nos dois lados, com trackers WSS compartilhados e selecionados pelo app. Validar o hash, ignorar fontes e trackers arbitrários do link, tratar nomes como texto e não executar o conteúdo. Sem analytics ou logs de magnet. O link não autentica o destinatário: quem o obtiver pode baixar; pares e trackers podem conhecer endereços de rede e identificadores. Não prometer anonimato ou criptografia ponta a ponta do arquivo. Não operar backend, tracker próprio ou relay nesta versão. Redes restritivas podem impedir a conexão.

## Alternativas ao P2P

- Configurar uma alternativa preferida ou nenhuma (padrão). Manter Google Drive, S3 compatível, Supabase e 0x0.st. Preservar configurações antigas sem interpretar a escolha anterior de provedor como consentimento para upload automático. Para Drive, completar autorização OAuth de aplicativo desktop pelo navegador do sistema, solicitar acesso `drive.file`, proteger tokens com armazenamento seguro do sistema e eliminar o ID de pasta fictício. Não embutir segredos no site.
- Em falha ou demora, oferecer nova tentativa ou envio pelo provedor configurado. A ausência de pares pode significar apenas que ninguém abriu o link. Nunca transferir para nuvem sem confirmação por arquivo. Explicar que o provedor receberá uma cópia e que o novo link deve ser enviado ao destinatário; o link P2P não redireciona. Permitir escolha manual de outro serviço. Avisar se o link puder ser usado por qualquer pessoa que o possua.
- Somente em hospedagem pública gratuita como 0x0.st, exibir um botão ⓘ em destaque com aviso por foco, hover e clique: “Provedor Gratuito — Evite compartilhar arquivos extremamente privados. A retenção e o acesso dependem do provedor.” Não adicionar um serviço não validado só para ampliar a lista.

## Publicação e validação

Build estático independente do pacote Electron; publicar apenas o receptor no Pages, associar `fdrop.kore.rest` como domínio personalizado e conferir DNS e HTTPS. Não alterar o domínio raiz nem sobrescrever registros ou projetos alheios. Exige autorização Cloudflare para Pages e a zona. Sem acesso, deixar build e instruções prontos e indicar o que não foi publicado. Não publicar release do desktop nesta etapa.

Testar geração e validação de links, falhas e consentimento, parada e histórico. Verificar os builds e testar a troca entre dois clientes com arquivo não sensível, inclusive com o painel oculto, salvamento e comparação de bytes. Verificar layouts compacto e móvel, avisos por teclado e mouse, links inválidos e estados sem pares. Validar integrações reais só com acesso autorizado. Versões das dependências, estrutura dos componentes, limites de memória do navegador, temporizações e detalhes visuais ficam a cargo da implementação, com limites explicitados ao usuário.
