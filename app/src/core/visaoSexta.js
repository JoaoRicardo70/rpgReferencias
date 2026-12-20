// ==========================================
// 👁️ A SEXTA-FEIRA ENXERGA A TELA — lógica pura.
//
// Dois jeitos: o botão 👁️ manda uma foto da tela junto com a mensagem, ou ela mesma pede (ferramenta olhar_a_tela)
// quando a pergunta depende do que está aparecendo. A foto é do app (sem a gaveta dela por cima); com o Mapa 3D
// aberto, vai também uma foto da cena 3D (o canvas WebGL não entra na foto da página).
// A captura mora em services/capturaTela.js; o envio da imagem ao Gemini, em services/sextaFeiraIA.js.
// ==========================================

export const NOME_OLHAR_TELA = 'olhar_a_tela';

export const DECLARACAO_OLHAR_TELA = {
    name: NOME_OLHAR_TELA,
    description: 'Tira uma foto da tela de quem fala (o app como está agora, mais a cena do Mapa 3D se estiver aberta) e te mostra. Use quando a pergunta depender do que está aparecendo ("o que você acha disso?", "olha meu mapa", "tá certo esse layout?") ou para conferir algo que você abriu com abrir_na_tela. Não use para dados que as outras ferramentas já leem (ficha, combate, feed).',
    parameters: {
        type: 'OBJECT',
        properties: {
            motivo: { type: 'STRING', description: 'O que você quer ver (uma frase curta).' },
        },
    },
};

// Elementos que nunca entram na foto: a própria Sexta-Feira (gaveta, botão), avisos passageiros e o que pedir sigilo.
export const SELETORES_FORA_DA_FOTO = ['.sexta-gaveta', '.sexta-gaveta-botao', '[data-sem-captura]'];

export function ficaForaDaFoto(no) {
    if (!no || no.nodeType !== 1 || typeof no.matches !== 'function') return false;
    return SELETORES_FORA_DA_FOTO.some((sel) => { try { return no.matches(sel); } catch (e) { return false; } });
}

export const LARGURA_MAX_FOTO = 1280;

// Escala para a foto caber em LARGURA_MAX_FOTO (nunca aumenta).
export function escalaDaFoto(largura, max = LARGURA_MAX_FOTO) {
    const l = Number(largura) || 0;
    if (l <= 0) return 1;
    return Math.min(1, max / l);
}

// "data:image/jpeg;base64,AAAA" → { mimeType, data }, ou null se não for uma imagem em base64.
export function separarDataUrl(dataUrl) {
    const m = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(String(dataUrl || ''));
    if (!m || !m[2] || m[2].length < 16) return null;
    return { mimeType: m[1].toLowerCase(), data: m[2] };
}

// Parte de imagem para o Gemini.
export function parteDeImagem(imagem) {
    if (!imagem || !imagem.data || !imagem.mimeType) return null;
    return { inlineData: { mimeType: imagem.mimeType, data: imagem.data } };
}

// Texto que acompanha as fotos (o modelo sabe o que é cada uma).
export function legendaDasFotos(imagens, aba = '') {
    const lista = (Array.isArray(imagens) ? imagens : []).filter(i => i && i.data);
    if (!lista.length) return '';
    const nomes = lista.map((i, n) => `${n + 1}) ${i.rotulo || 'tela'}`).join('; ');
    return `[Tela de quem fala${aba ? ` (aba: ${aba})` : ''}: ${nomes}. É o que a pessoa está vendo agora.]`;
}

// Junta texto + fotos na última mensagem do usuário (sem mexer no histórico original).
export function adicionarImagensAoPedido(contents, imagens, aba = '') {
    const partes = (Array.isArray(imagens) ? imagens : []).map(parteDeImagem).filter(Boolean);
    const lista = (contents || []).map(c => ({ role: c.role, parts: c.parts.map(p => ({ ...p })) }));
    if (!partes.length) return lista;
    const legenda = legendaDasFotos(imagens, aba);
    const ultima = lista[lista.length - 1];
    if (ultima && ultima.role === 'user') ultima.parts.push(...(legenda ? [{ text: legenda }] : []), ...partes);
    else lista.push({ role: 'user', parts: [...(legenda ? [{ text: legenda }] : []), ...partes] });
    return lista;
}

// Nome legível da aba aberta (para a legenda da foto): "aba-grimorio" → "Grimório".
export function nomeDaAba(aba, destinos = {}) {
    const id = String(aba || '');
    if (!id) return '';
    const achado = Object.values(destinos || {}).find(d => d && d.aba === id && !d.paginaFicha);
    return achado ? achado.rotulo : id.replace(/^aba-/, '');
}
