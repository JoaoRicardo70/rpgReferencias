// ==========================================
// ⚙️ QUALIDADE GRÁFICA DO 3D (item 9): Alta (como sempre foi), Média e Baixa, para quem tem um computador mais
// fraco. Escolhida no botão da barra da câmera (Tabuleiro3D.jsx) e guardada neste computador (localStorage
// 'rpgQualidade3D'): cada um escolhe a sua, nada vai para o Firebase. Só muda o desenho, nunca as regras.
// ==========================================

export const QUALIDADE_ALTA = 'alta';
export const QUALIDADE_MEDIA = 'media';
export const QUALIDADE_BAIXA = 'baixa';
export const QUALIDADES = [QUALIDADE_ALTA, QUALIDADE_MEDIA, QUALIDADE_BAIXA];
export const QUALIDADE_PADRAO = QUALIDADE_ALTA;
export const CHAVE_QUALIDADE_3D = 'rpgQualidade3D';

// O que cada nível liga:
// - dpr: resolução da cena em relação à tela ([mínimo, máximo]; em telas de alta densidade o máximo pesa muito);
// - sombras / mapaDeSombra: sombras do sol e o tamanho do mapa de sombra (mais pixels = sombra mais nítida);
// - antisserrilhado: bordas suaves (só muda ao recriar a cena);
// - anisotropia: TETO da nitidez das texturas vistas de lado (chão ao longe; cada textura tem a sua, até este teto);
// - granulado: o relevo fino do chão gerado (bump);
// - faiscas: fração das faíscas dos golpes (EfeitosPoder3D);
// - grama: tufos de grama 3D por casa no chão gerado (Grama3D; 0 = sem grama);
// - clima: fração da chuva/neve (Clima3D).
const NIVEIS = {
    [QUALIDADE_ALTA]: { rotulo: '✨ Alta', dpr: [1, 2], sombras: true, mapaDeSombra: 2048, antisserrilhado: true, anisotropia: 16, granulado: true, faiscas: 1, grama: 6, clima: 1 },
    [QUALIDADE_MEDIA]: { rotulo: '⚖️ Média', dpr: [1, 1.25], sombras: true, mapaDeSombra: 1024, antisserrilhado: true, anisotropia: 4, granulado: true, faiscas: 0.6, grama: 3, clima: 0.55 },
    [QUALIDADE_BAIXA]: { rotulo: '🐢 Baixa', dpr: [0.75, 1], sombras: false, mapaDeSombra: 512, antisserrilhado: false, anisotropia: 1, granulado: false, faiscas: 0.35, grama: 0, clima: 0.3 },
};

export const qualidadeValida = (q) => (QUALIDADES.includes(q) ? q : QUALIDADE_PADRAO);

// As opções de desenho de um nível (cópia: quem chama pode mexer sem estragar a tabela).
export function opcoesDaQualidade(q) {
    const n = NIVEIS[qualidadeValida(q)];
    return { ...n, dpr: [...n.dpr] };
}

// O botão vai Alta → Média → Baixa → Alta.
export function proximaQualidade(q) {
    const i = QUALIDADES.indexOf(qualidadeValida(q));
    return QUALIDADES[(i + 1) % QUALIDADES.length];
}

// Quantas faíscas desenhar num nível (pelo menos 1 quando havia alguma).
export function faiscasNaQualidade(quantidade, q) {
    const n = Math.max(0, Math.floor(Number(quantidade) || 0));
    if (n === 0) return 0;
    return Math.max(1, Math.round(n * opcoesDaQualidade(q).faiscas));
}

// Chave da cena: o antisserrilhado e as sombras só mudam recriando o desenho (o WebGL não troca isso depois).
export function chaveDaCena(q) {
    const o = opcoesDaQualidade(q);
    return `${o.antisserrilhado ? 'aa' : 'sem-aa'}-${o.sombras ? 'sombra' : 'sem-sombra'}`;
}

// Lê/grava a escolha neste computador. Sem localStorage (modo privado, testes): fica a padrão, sem erro.
export function lerQualidadeSalva(armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    try { return qualidadeValida(armazenamento ? armazenamento.getItem(CHAVE_QUALIDADE_3D) : null); } catch (erro) { return QUALIDADE_PADRAO; }
}

export function salvarQualidade(q, armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    try { if (armazenamento) armazenamento.setItem(CHAVE_QUALIDADE_3D, qualidadeValida(q)); } catch (erro) { /* sem espaço/privado: só não lembra */ }
}
