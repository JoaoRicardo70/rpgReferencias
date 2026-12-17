const { app, BrowserWindow, ipcMain, dialog, session, shell } = require('electron');
const path = require('path');

// 👇 FORÇA O WINDOWS A RECONHECER O SEU NOME, NÃO O DO ELECTRON 👇
app.setAppUserModelId("RPG Anime System");

const URL_DO_APP = 'https://rpg-referencias.web.app';

// 🔒 Segurança do renderer: o site remoto roda isolado (sem Node, com contextIsolation e sandbox). Só a origem do
// app pode navegar dentro da janela; qualquer outro link abre no navegador padrão, e apenas se for https:.
// Em desenvolvimento (app não empacotado) o localhost também é aceito.
const ORIGENS_DO_APP = new Set([new URL(URL_DO_APP).origin]);
if (!app.isPackaged) {
  ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'].forEach((o) => ORIGENS_DO_APP.add(o));
}

function origemDoApp(url) {
  try { return ORIGENS_DO_APP.has(new URL(url).origin); } catch (e) { return false; }
}

// Abre no navegador do sistema só URLs https: bem formadas (nunca file:, javascript:, data:, smb:, etc.).
function abrirExternoSeguro(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' && !u.username && !u.password) shell.openExternal(u.href);
  } catch (e) { /* URL inválida: ignora */ }
}

// Permissões que o app usa: microfone (voz e gravador; a câmera NÃO é usada), captura do próprio app (gravador),
// tela cheia, cópia para a área de transferência e a trava do mouse (pointerLock: olhar em 1ª pessoa no mapa 3D
// só mexendo o mouse). Só para a origem do app; o resto é negado.
// O iframe do YouTube (Mesa de Som) pode pedir tela cheia.
const ORIGENS_TELA_CHEIA_EXTRA = new Set(['https://www.youtube.com', 'https://www.youtube-nocookie.com']);
const PERMISSOES_PERMITIDAS = new Set(['media', 'display-capture', 'fullscreen', 'clipboard-sanitized-write', 'pointerLock']);

function permissaoPermitida(permissao, origem, detalhes) {
  if (permissao === 'fullscreen') {
    let o = '';
    try { o = new URL(origem).origin; } catch (e) { /* origem inválida */ }
    if (ORIGENS_TELA_CHEIA_EXTRA.has(o)) return true;
  }
  if (!origemDoApp(origem) || !PERMISSOES_PERMITIDAS.has(permissao)) return false;
  if (permissao === 'media') {
    if (detalhes && detalhes.mediaType === 'video') return false; // handler de checagem: câmera negada
    const tipos = (detalhes && detalhes.mediaTypes) || ['audio'];
    return tipos.every((t) => t === 'audio');
  }
  return true;
}

function endurecerSessao(ses) {
  ses.setPermissionRequestHandler((wc, permissao, callback, detalhes) => {
    const origem = (detalhes && detalhes.requestingUrl) || (wc && wc.getURL && wc.getURL()) || '';
    callback(permissaoPermitida(permissao, origem, detalhes));
  });
  ses.setPermissionCheckHandler((wc, permissao, origem, detalhes) => {
    return permissaoPermitida(permissao, origem || (detalhes && detalhes.requestingUrl) || '', detalhes);
  });
}

// 🎬 O gravador de sessão precisa que a janela continue "viva" com o app minimizado ou coberto por
// outra janela: sem estes ajustes o Chromium pausa a renderização e os timers, e a gravação da tela
// (e o filtro de ruído da Sala da Party) congelam assim que você minimiza.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

// 🔄 Atualização automática: o instalador novo é publicado em URL_DO_APP/desktop (ver
// .github/workflows/deploy.yml). O app confere ao abrir e a cada 30 minutos, baixa em segundo plano e
// pergunta se pode reiniciar. Só vale no app instalado (em desenvolvimento não há o que atualizar).
// Mudanças no SITE já chegam sozinhas; isto só cobre mudanças neste arquivo e no preload.cjs.
const INTERVALO_CHECAGEM_ATUALIZACAO_MS = 30 * 60 * 1000;

function iniciarAtualizador(getJanela) {
  if (!app.isPackaged) return;
  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (e) {
    console.error('Atualizador indisponível:', e);
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('error', (e) => console.error('Erro ao atualizar:', e));
  let avisado = false;
  autoUpdater.on('update-downloaded', (info) => {
    // As checagens seguintes reemitem este evento: pergunta uma vez só. Quem escolher "Depois"
    // recebe a atualização ao fechar o app (autoInstallOnAppQuit).
    if (avisado) return;
    avisado = true;
    const janela = getJanela();
    const opcoes = {
      type: 'info',
      title: 'RPG Anime System',
      message: `A versão ${info.version} do aplicativo foi baixada.`,
      detail: 'Reiniciar agora para atualizar? Se escolher "Depois", ela será instalada quando você fechar o app.',
      buttons: ['Reiniciar agora', 'Depois'],
      defaultId: 0,
      cancelId: 1,
    };
    const aberto = janela && !janela.isDestroyed();
    (aberto ? dialog.showMessageBox(janela, opcoes) : dialog.showMessageBox(opcoes)).then((r) => {
      if (r.response === 0) autoUpdater.quitAndInstall(true, true);
    });
  });
  const checar = () => autoUpdater.checkForUpdates().catch((e) => console.error('Falha ao checar atualização:', e));
  checar();
  setInterval(checar, INTERVALO_CHECAGEM_ATUALIZACAO_MS);
}

// Tecla -> o que fazer com o zoom: 0.5 aumenta, -0.5 diminui, 0 restaura, null não é de zoom.
function acaoDeZoom(tecla, codigo) {
  if (tecla === '+' || tecla === '=' || codigo === 'NumpadAdd' || codigo === 'Equal') return 0.5;
  if (tecla === '-' || tecla === '_' || codigo === 'NumpadSubtract' || codigo === 'Minus') return -0.5;
  if (tecla === '0' || codigo === 'Numpad0' || codigo === 'Digit0') return 0;
  return null;
}

let janelaPrincipal = null;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    title: "RPG Anime System - Forja Definitiva", // 👈 Força o título da janela
    icon: path.join(__dirname, 'logo.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      backgroundThrottling: false,
      preload: path.join(__dirname, 'preload.cjs'),
    }
  });

  endurecerSessao(session.defaultSession);

  // Links: só a origem do app navega na janela; o resto vai para o navegador padrão (https:) ou é bloqueado.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!origemDoApp(url)) abrirExternoSeguro(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (origemDoApp(url)) return;
    event.preventDefault();
    abrirExternoSeguro(url);
  });
  win.webContents.on('will-attach-webview', (event) => event.preventDefault());

  janelaPrincipal = win;
  win.on('closed', () => { janelaPrincipal = null; });

  // 🎬 getDisplayMedia() no Electron não abre nenhum seletor por conta própria: sem este handler o
  // pedido de captura de tela é recusado e o gravador cai para "somente áudio". Entrega o próprio
  // conteúdo do app (o frame que pediu, só se for o site do app) — captura só o app, não a tela toda,
  // e continua entregando quadros com a janela minimizada.
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    let origemDoApp = false;
    try { origemDoApp = new URL(request.securityOrigin).origin === URL_DO_APP; } catch (e) { /* origem inválida */ }
    // Só o quadro principal do app pode pedir a captura (não subquadros/iframes).
    if (!origemDoApp || !request.frame || request.frame.parent) return callback({});
    // audio: o áudio desse mesmo quadro (música da Mesa de Som, incluindo o iframe do YouTube, e as vozes como
    // o jogador as ouve) — nunca o áudio do sistema. É por aqui que a música entra na gravação e nos clipes.
    // enableLocalEcho: true é essencial -- por padrão, ao capturar o áudio de um WebFrameMain o próprio
    // Electron MUTA a reprodução local desse quadro enquanto dura a captura (é a causa real da música e
    // das vozes da Sala da Party ficarem mudas para quem está gravando ou com o buffer de clipes ligado:
    // nenhuma configuração de getDisplayMedia/getUserMedia no lado do site alcança isso, e nenhuma opção
    // do Windows tem qualquer efeito aqui -- é o Electron, não o Chrome nem o Windows). Sem risco de eco
    // duplicado aqui: o áudio capturado só alimenta o arquivo gravado, nunca é reenviado a ninguém.
    callback({ video: request.frame, audio: request.frame, enableLocalEcho: true });
  }, { useSystemPicker: false });

  // 🔍 Zoom da janela por teclado. O atalho padrão do menu do Electron ("Ctrl + Plus") só dispara com Shift e,
  // em vários teclados (ABNT2, por exemplo), Ctrl + "+" / "=" não aumenta nada, enquanto Ctrl + "-" diminui:
  // a pessoa dava zoom out sem conseguir voltar. Aqui Ctrl + "+", "=" ou "+" do teclado numérico aumenta,
  // Ctrl + "-" diminui e Ctrl + 0 volta ao tamanho normal. O nível fica entre -3 e +5.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return;
    const passo = acaoDeZoom(input.key, input.code);
    if (passo === null) return;
    event.preventDefault();
    const wc = win.webContents;
    wc.setZoomLevel(passo === 0 ? 0 : Math.min(5, Math.max(-3, wc.getZoomLevel() + passo)));
  });
  // Ctrl + roda do mouse também funciona no Chromium, mas guardamos o mesmo limite.
  win.webContents.on('zoom-changed', (event, direcao) => {
    const wc = win.webContents;
    wc.setZoomLevel(Math.min(5, Math.max(-3, wc.getZoomLevel() + (direcao === 'in' ? 0.5 : -0.5))));
  });

  win.webContents.session.clearCache();
  win.webContents.session.clearStorageData({ storages: ['serviceworkers'] });

  // 🔥 CORREÇÃO VITAL: Apontando para o seu domínio real 🔥
  win.loadURL(URL_DO_APP);

  // 🔥 CORREÇÃO DEFINITIVA: alert()/confirm() nativos do Chromium (window.alert/window.confirm)
  // roubam o foco de teclado da janela e, ao fechar, o Electron/Chromium no Windows não devolve
  // esse foco de forma confiável — o usuário via a janela normal, mas nenhum campo aceitava
  // clique/digitação até um alt-tab manual. A primeira tentativa (só reagir ao evento 'focus' da
  // BrowserWindow) NÃO resolveu na prática: esse diálogo nativo trava a Thread da renderer sem
  // necessariamente tirar o foco em nível de SO da janela principal, então o evento 'focus'
  // simplesmente nunca disparava de volta.
  //
  // A correção de verdade: preload.cjs substitui window.alert/window.confirm ANTES da página
  // carregar, redirecionando cada chamada via IPC síncrono pros handlers abaixo, que usam
  // dialog.showMessageBoxSync (o diálogo NATIVO do próprio Electron, devidamente integrado ao
  // gerenciamento de foco de janelas do Electron — não o do Chromium). Como
  // showMessageBoxSync BLOQUEIA o processo principal até o usuário fechar o diálogo, o
  // win.focus()/win.webContents.focus() abaixo roda no EXATO instante em que o diálogo fecha,
  // sem depender de nenhum evento que talvez nunca dispare. win.blur() antes do win.focus() força
  // o Windows a redespachar o foco de teclado, em vez de assumir que a janela "já estava" em foco.
  const refocarJanela = () => {
    if (win.isDestroyed()) return;
    win.blur();
    win.focus();
    win.webContents.focus();
  };

  // 🔥 event.returnValue precisa ser atribuído SEMPRE, mesmo se showMessageBoxSync lançar (ex.:
  // janela destruída no meio da chamada, numa corrida com o fechamento do app) — sem o
  // try/finally, uma exceção aqui deixaria o ipcRenderer.sendSync() da preload.cjs esperando pra
  // sempre uma resposta que nunca chega, reproduzindo o EXATO mesmo travamento de input que esta
  // correção existe pra resolver, só que por um caminho diferente.
  ipcMain.on('electron-alert', (event, mensagem) => {
    if (!origemDoApp(event.senderFrame && event.senderFrame.url)) { event.returnValue = undefined; return; }
    try {
      dialog.showMessageBoxSync(win, {
        type: 'info',
        title: 'RPG Anime System',
        message: String(mensagem ?? ''),
        buttons: ['OK'],
      });
    } finally {
      event.returnValue = undefined;
      refocarJanela();
    }
  });

  ipcMain.on('electron-confirm', (event, mensagem) => {
    if (!origemDoApp(event.senderFrame && event.senderFrame.url)) { event.returnValue = false; return; }
    let resultado;
    try {
      resultado = dialog.showMessageBoxSync(win, {
        type: 'question',
        title: 'RPG Anime System',
        message: String(mensagem ?? ''),
        buttons: ['OK', 'Cancelar'],
        defaultId: 0,
        cancelId: 1,
      });
    } finally {
      event.returnValue = resultado === 0;
      refocarJanela();
    }
  });

  // 🔥 Mantido como rede de segurança pra qualquer OUTRO diálogo nativo que não passe pelos
  // handlers acima (ex.: seletor de arquivo do sistema) — não atrapalha, e nesses casos o Windows
  // costuma disparar 'focus' corretamente ao fechar.
  win.on('focus', () => {
    setTimeout(() => win.webContents.focus(), 0);
  });
}

app.whenReady().then(() => {
  createWindow();
  iniciarAtualizador(() => janelaPrincipal);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
