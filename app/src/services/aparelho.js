// 📱💻 Identidade DESTE aparelho (navegador/app instalado), guardada no próprio navegador: o PC e o celular da mesma
// conta têm ids diferentes, e o mesmo aparelho mantém o seu depois de recarregar. Serve para saber QUAL aparelho de um
// jogador está na call (cenario.tavernaAparelhos), já que a presença na Sala da Party é por nome.
const CHAVE = 'rpgAparelhoId';
let emMemoria = '';

export function idDesteAparelho() {
    if (emMemoria) return emMemoria;
    try {
        const salvo = localStorage.getItem(CHAVE);
        if (salvo) { emMemoria = salvo; return salvo; }
    } catch (e) { /* sem localStorage: fica só nesta página */ }
    emMemoria = `ap_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    try { localStorage.setItem(CHAVE, emMemoria); } catch (e) { /* sem localStorage */ }
    return emMemoria;
}
