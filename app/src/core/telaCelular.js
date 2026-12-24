// ==========================================
// 📱 TELA DE CELULAR — lógica pura. Numa tela estreita (celular em pé) ou baixa com toque (celular deitado), o app troca a
// navegação escolhida no computador (Orbe, Mesa, Hub, Barra) por uma barra de botões embaixo, feita para o dedo.
// A escolha de Perfil > Aparência continua guardada e volta a valer quando a tela é grande de novo (nada é apagado).
// ==========================================

export const CONSULTA_TELA_CELULAR = '(max-width: 700px), (pointer: coarse) and (max-height: 500px)';
export const MODO_CELULAR = 'celular';

// Botões fixos da barra de baixo (além da Sexta-Feira e do "Mais"). O resto das áreas fica dentro do "Mais".
export const ABAS_BARRA_CELULAR = [
    { id: 'aba-Ficha Def', icone: '📝', rotulo: 'Ficha' },
    { id: 'aba-combate', icone: '⚔️', rotulo: 'Combate' },
    { id: 'aba-mapa', icone: '🗺️', rotulo: 'Mapa' }
];
export const ABA_INICIAL_CELULAR = 'aba-Ficha Def';

export function telaEhDeCelular(janela) {
    try {
        return !!(janela && typeof janela.matchMedia === 'function' && janela.matchMedia(CONSULTA_TELA_CELULAR).matches);
    } catch (e) { return false; }
}

// O modo que manda na tela agora: no celular é sempre a barra de baixo; fora dele, o que o jogador escolheu.
export function modoNavegacaoEfetivo(modo, celular) {
    return celular ? MODO_CELULAR : modo;
}

// Abas que só existem em outro modo (a tela "Mesa" do Hub) não têm lugar no celular: volta para a Ficha.
export function abaValidaNoCelular(aba, abasDoMais) {
    if (ABAS_BARRA_CELULAR.some(a => a.id === aba)) return aba;
    if (Array.isArray(abasDoMais) && abasDoMais.some(d => d.id === aba)) return aba;
    return ABA_INICIAL_CELULAR;
}

// O que vai para dentro do "Mais": todos os destinos (core/navegacao.js > listarDestinos) menos os que já têm botão na barra.
export function destinosDoMais(destinos) {
    const naBarra = new Set(ABAS_BARRA_CELULAR.map(a => a.id));
    return (Array.isArray(destinos) ? destinos : []).filter(d => d && !naBarra.has(d.id));
}

export function abaEstaNoMais(aba, destinos) {
    return destinosDoMais(destinos).some(d => d.id === aba);
}
