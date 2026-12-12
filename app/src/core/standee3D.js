// 🪧 Standee: o personagem no 3D é uma placa em pé com a imagem da ficha, sobre uma base redonda na cor do jogador
// (como um boneco de papelão de mesa). A placa sempre vira de frente para a câmera, girando só em pé (eixo vertical).
// Medidas em casas (1 casa = 1 unidade do 3D). Funções puras: o desenho no canvas fica em components/mapa/texturaStandee.js.

export const LARGURA_PLACA = 0.8;
export const ALTURA_PLACA = 1.1;
export const ALTURA_BASE = 0.07;
export const RAIO_BASE = 0.36;
export const FOLGA_DO_ROTULO = 0.05; // o nome fica logo acima da placa (o rótulo sobe a partir daí, ver .token3d-rotulo)

// Tamanho das texturas em pixels (mesma proporção da placa) e do retrato redondo em cima da base.
export const PX_LARGURA_PLACA = 256;
export const PX_ALTURA_PLACA = Math.round(PX_LARGURA_PLACA * (ALTURA_PLACA / LARGURA_PLACA)); // 352
export const PX_RETRATO = 128;
export const PX_BORDA = 10;
export const PX_CANTO = 26;

// Cores do desenho (o tema neon do 3D, como as de core/relevo3D.js).
export const COR_FUNDO_PLACA = '#0b0d14';
export const COR_LETRA = '#ffffff';
export const COR_SEM_TINGIR = '#ffffff'; // material branco: a textura aparece com as cores dela

// Onde a imagem é "ancorada" na vertical ao cortar para caber: retratos costumam ter o rosto no terço de cima.
export const ANCORA_VERTICAL = 0.3;

// Corte "cobrir": o maior pedaço da imagem com a proporção do alvo, centrado na horizontal e ancorado na vertical.
// Devolve { sx, sy, sw, sh } em pixels da imagem (o que passar para drawImage), ou null se as medidas não servem.
export function recorteCobrir(larguraImg, alturaImg, larguraAlvo, alturaAlvo, ancoraVertical = ANCORA_VERTICAL) {
    if (!(larguraImg > 0) || !(alturaImg > 0) || !(larguraAlvo > 0) || !(alturaAlvo > 0)) return null;
    const propImg = larguraImg / alturaImg;
    const propAlvo = larguraAlvo / alturaAlvo;
    const ancora = Math.min(1, Math.max(0, Number.isFinite(ancoraVertical) ? ancoraVertical : 0.5));
    if (propImg > propAlvo) {
        // Imagem mais larga: usa a altura toda e corta as laterais.
        const sw = alturaImg * propAlvo;
        return { sx: (larguraImg - sw) / 2, sy: 0, sw, sh: alturaImg };
    }
    // Imagem mais alta (ou igual): usa a largura toda e corta em cima/embaixo.
    const sh = larguraImg / propAlvo;
    return { sx: 0, sy: (alturaImg - sh) * ancora, sw: larguraImg, sh };
}

// A letra da placa quando não há imagem (ou ela não carrega): a inicial do nome; vulto é sempre "?".
export function letraDoToken(tk) {
    if (!tk || tk.vulto) return '?';
    const nome = typeof tk.nome === 'string' ? tk.nome.trim() : '';
    if (!nome) return '?';
    return Array.from(nome)[0].toUpperCase();
}

// Imagem que a placa deve mostrar: só texto não vazio; vulto nunca mostra a imagem de ninguém.
export function imagemDoToken(tk) {
    if (!tk || tk.vulto) return '';
    return typeof tk.img === 'string' ? tk.img.trim() : '';
}

// Ângulo (em volta do eixo vertical) que deixa a frente da placa (+Z) virada para a câmera.
export function anguloParaCamera(x, z, cameraX, cameraZ) {
    const dx = cameraX - x;
    const dz = cameraZ - z;
    if (!Number.isFinite(dx) || !Number.isFinite(dz) || (dx === 0 && dz === 0)) return 0;
    return Math.atan2(dx, dz);
}

// Altura do rótulo (nome) acima dos pés do standee.
export function alturaDoRotulo() {
    return ALTURA_BASE + ALTURA_PLACA + FOLGA_DO_ROTULO;
}
