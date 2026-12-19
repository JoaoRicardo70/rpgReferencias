// ==========================================
// ❔ DICA DE CONTROLES DO 3D — na primeira vez que alguém abre o tabuleiro 3D neste computador aparece um cartão com
// os controles (câmera, andar, voar, régua, "Olhem aqui"...). "Entendi" fecha e lembra (localStorage); o botão ❔ da
// barra da câmera abre de novo quando quiser. Só texto: nada aqui muda regras.
// ==========================================

export const CHAVE_AJUDA_3D = 'rpgAjuda3D_vista';
// Mude a versão quando os controles mudarem bastante: quem já viu a antiga vê a nova uma vez.
export const VERSAO_DA_AJUDA = '1';

const local = () => (typeof localStorage !== 'undefined' ? localStorage : null);

// Já viu esta versão da dica? Sem localStorage (modo privado, testes): conta como visto (não fica abrindo sozinho).
export function jaViuAjuda(armazenamento = local()) {
    try { return !armazenamento || armazenamento.getItem(CHAVE_AJUDA_3D) === VERSAO_DA_AJUDA; } catch (erro) { return true; }
}

export function marcarAjudaVista(armazenamento = local()) {
    try { if (armazenamento) armazenamento.setItem(CHAVE_AJUDA_3D, VERSAO_DA_AJUDA); } catch (erro) { /* sem espaço/privado: só não lembra */ }
}

// As seções do cartão: [{ titulo, itens: [{ teclas: ['W', 'A', 'S', 'D'], texto }] }]. Quem não tem personagem no
// mapa (o Mestre só olhando) não vê a parte de andar com o personagem.
export function secoesDaAjuda({ temPersonagem = true } = {}) {
    const secoes = [
        {
            titulo: '🎥 Câmera',
            itens: [
                { teclas: ['Livre'], texto: 'arraste para girar, botão direito arrasta, roda do mouse aproxima' },
                ...(temPersonagem ? [
                    { teclas: ['Seguir'], texto: 'a câmera acompanha o seu personagem' },
                    { teclas: ['1ª pessoa'], texto: 'clique no tabuleiro para travar o mouse e olhar mexendo; Esc solta' },
                ] : []),
            ],
        },
    ];
    if (temPersonagem) {
        secoes.push({
            titulo: '🏃 Andar e voar (Seguir e 1ª pessoa)',
            itens: [
                { teclas: ['W', 'A', 'S', 'D'], texto: 'anda para onde a câmera olha (as setas também)' },
                { teclas: ['Espaço'], texto: 'sobe / voa' },
                { teclas: ['Shift', 'C'], texto: 'desce' },
                { teclas: ['Clique'], texto: 'numa casa: vai até lá · num personagem: mira nele' },
            ],
        });
    }
    secoes.push({
        titulo: '🧰 Ferramentas',
        itens: [
            { teclas: ['R'], texto: 'régua: mede casas e metros até onde o mouse aponta (clique fixa)' },
            { teclas: ['G'], texto: '"Olhem aqui": marca a casa apontada para todos (Alt+clique também)' },
            { teclas: ['✨'], texto: 'qualidade gráfica: Alta, Média ou Baixa (para PC mais fraco)' },
            { teclas: ['🔔'], texto: 'a Sexta-Feira avisa à direita: Vida baixa, sua vez, você é o próximo (🔈 liga a voz)' },
        ],
    });
    return secoes;
}
