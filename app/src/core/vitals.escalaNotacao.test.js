import { describe, it, expect } from 'vitest';
import { getMaximo, getMaximoSemFormas } from './attributes.js';
import { capturarMaximosAtuais, rescalarVitaisProporcional, calcVitalScale } from './vitals.js';
import { calcularFatorMultiplicadorForca } from './poder.js';

// ---------------------------------------------------------------------------
// QA — REGRESSÃO DEFINITIVA do bug "ativar/desativar Formas drena Energia" (5ª e última causa
// raiz encontrada, depois de 4 tentativas anteriores que corrigiam sintomas reais mas não a causa
// de verdade que o jogador estava vendo na tela).
//
// A causa real: "atual" é guardado já na ESCALA DE EXIBIÇÃO comprimida (calcVitalScale/
// mxDisplay), a MESMA notação que StatusSubComponents.jsx/Marcados.jsx/DiarioNPC.jsx usam pra
// mostrar o valor na tela — não no valor bruto de getMaximo. Quando um toggle de Forma empurra o
// máximo bruto através de uma fronteira de dígitos (o limiar que dispara a compressão de
// notação), a escala de exibição muda MESMO QUE O MÁXIMO BRUTO TENHA CRESCIDO — e os componentes
// de exibição, recalculando a escala do zero a cada render, truncavam "atual" (nunca alterado no
// dado bruto) pra caber no novo teto exibido, que podia ser MUITO menor. Nem convertendo "atual"
// pra nova notação (4ª tentativa) resolvia de verdade: a conversão preservava a quantidade
// absoluta, mas o NÚMERO exibido na tela ainda caía (ex.: 90.000.000 -> 9.000.000), e não existe
// nenhum indicador de "casa decimal" na UI pra avisar o jogador que só a notação mudou.
//
// A correção definitiva (5ª rodada): quem decide a ESCALA DE NOTAÇÃO (p) nunca mais é o máximo
// completo — é o máximo ESTÁVEL (getMaximoSemFormas, com o multiplicador de Formas travado fora).
// O máximo COMPLETO (com Formas) continua sendo o numerador do valor exibido. Ativar/desativar uma
// Forma pura nunca muda "p" (o estável não mudou), então o teto exibido só CRESCE ou volta ao
// normal — nunca "pula" de notação e aparenta encolher.
// ---------------------------------------------------------------------------

// A Forma que multiplica os vitais aqui é a de um Pacto sincronizado: multiplicador de Poder vira Poder direto e não mexe nos vitais.
// Réplica EXATA da lógica de exibição de StatusSubComponents.jsx/Marcados.jsx/DiarioNPC.jsx —
// simula o que o jogador REALMENTE vê na tela, não só o dado bruto armazenado.
function calcVitalScaleLocal(rawMx, key, rawMxParaEscala = rawMx) {
    if (!rawMx || rawMx <= 0) return { p: 0, mxDisplay: 0 };
    const limit = (key === 'vida' || key === 'pv' || key === 'pm') ? 8 : 9;
    const baseEscala = (rawMxParaEscala && rawMxParaEscala > 0) ? rawMxParaEscala : rawMx;
    const strMx = Math.floor(baseEscala).toString();
    const p = Math.max(0, strMx.length - limit);
    const mxDisplay = p > 0 ? Math.floor(rawMx / Math.pow(10, p)) : Math.floor(rawMx);
    return { p, mxDisplay };
}
function oQueOJogadorVe(ficha, key) {
    const rawMx = getMaximo(ficha, key);
    const rawMxEstavel = getMaximoSemFormas(ficha, key);
    const { mxDisplay } = calcVitalScaleLocal(rawMx, key, rawMxEstavel);
    let atual = ficha[key]?.atual ?? mxDisplay;
    if (atual > mxDisplay) atual = mxDisplay;
    return atual;
}

// Escala que a tela mostra COM o Multiplicador de Força do vital (mesma unidade de getTetoExibidoComFator
// e de capturarMaximosAtuais/rescalarVitaisProporcional desde a 7ª rodada).
function escalaComFator(ficha, key) {
    const fator = calcularFatorMultiplicadorForca(ficha, key);
    return { fator, ...calcVitalScale(getMaximo(ficha, key) * fator, key, getMaximoSemFormas(ficha, key) * fator) };
}

function simulaToggle(ficha, mutarFn, vitais) {
    const oldM = capturarMaximosAtuais(ficha, vitais);
    mutarFn(ficha);
    rescalarVitaisProporcional(ficha, oldM, vitais);
}

describe('core/vitals - REGRESSÃO: mudança de escala de notação (calcVitalScale) ao cruzar fronteira de dígitos', () => {
    it('BUG REAL: ativar uma Forma que empurra o máximo de vida de 8 pra 9 dígitos (cruza a fronteira de compressão) NÃO derruba o valor exibido na tela', () => {
        const ficha = {
            vida: { base: 99999999, atual: 90000000, mFormas: 1.0 }, // 8 dígitos, sem compressão (p=0)
            forca: { base: 100 },
            seresSelados: [{ id: 's1', ativo: false, nome: 'Modo Vida',
                efeitos: [{ atributo: 'vida', propriedade: 'mformas', valor: 2 }] }], // empurra pra 9 dígitos
            inventario: [], passivas: [], poderes: [], combate: {}
        };

        const rawAntes = getMaximo(ficha, 'vida');
        const exibidoAntes = oQueOJogadorVe(ficha, 'vida');

        simulaToggle(ficha, f => { f.seresSelados[0].ativo = true; }, ['vida']);

        const rawDepois = getMaximo(ficha, 'vida');
        const exibidoDepois = oQueOJogadorVe(ficha, 'vida');

        expect(rawDepois).toBeGreaterThan(rawAntes); // máximo bruto realmente cresceu
        // O valor exibido não pode cair por causa da mudança de notação — ativar uma Forma que só
        // AUMENTA o máximo nunca deveria fazer a energia exibida cair.
        expect(exibidoDepois).toBeGreaterThanOrEqual(exibidoAntes * 0.99);
    });

    it('CICLO COMPLETO com cruzamento de escala: ativar (cruza fronteira) e desativar de volta preserva a MESMA quantidade exibida no final', () => {
        const ficha = {
            vida: { base: 99999999, atual: 90000000, mFormas: 1.0 },
            forca: { base: 100 },
            seresSelados: [{ id: 's1', ativo: false, nome: 'Modo Vida',
                efeitos: [{ atributo: 'vida', propriedade: 'mformas', valor: 2 }] }],
            inventario: [], passivas: [], poderes: [], combate: {}
        };

        const exibidoInicial = oQueOJogadorVe(ficha, 'vida');

        const rawInicial = getMaximo(ficha, 'vida');
        simulaToggle(ficha, f => { f.seresSelados[0].ativo = true; }, ['vida']);
        expect(getMaximo(ficha, 'vida')).toBeGreaterThan(rawInicial);
        simulaToggle(ficha, f => { f.seresSelados[0].ativo = false; }, ['vida']);

        const exibidoFinal = oQueOJogadorVe(ficha, 'vida');
        expect(exibidoFinal).toBe(exibidoInicial);
    });

    it('uma Forma que empurra o máximo COMPLETO através de uma fronteira de dígitos NÃO muda mais a escala de notação (só o máximo ESTÁVEL decide isso)', () => {
        const ficha = {
            mana: { base: 999999999, atual: 500000000, mFormas: 1.0 }, // mana: limite=9, 9 dígitos exatos -> p=0
            forca: { base: 100 },
            seresSelados: [{ id: 's1', ativo: false, nome: 'Modo Mana',
                efeitos: [{ atributo: 'mana', propriedade: 'mformas', valor: 10 }] }], // empurraria pra 10 dígitos no máximo COMPLETO
            inventario: [], passivas: [], poderes: [], combate: {}
        };

        simulaToggle(ficha, f => { f.seresSelados[0].ativo = true; }, ['mana']);

        const rawMaxCompletoDepois = getMaximo(ficha, 'mana');
        const rawMaxEstavelDepois = getMaximoSemFormas(ficha, 'mana');
        expect(rawMaxCompletoDepois).toBeGreaterThan(rawMaxEstavelDepois); // a Forma de fato infla o completo...
        expect(rawMaxEstavelDepois).toBe(999999999); // ...mas o estável (sem Formas) nunca muda

        const { p: pDepois } = calcVitalScaleLocal(rawMaxCompletoDepois, 'mana', rawMaxEstavelDepois);
        expect(pDepois).toBe(0); // escala decidida pelo estável -> nunca cruza fronteira só por causa da Forma
        expect(ficha.mana.atual).toBe(500000000); // "atual" nunca é tocado por um toggle puro de Forma
    });

    it('uma mudança ESTÁVEL de verdade (ex.: Prestígio/base crescendo, sem nenhuma Forma envolvida) que cruza uma fronteira de dígitos CONVERTE "atual" pra nova escala, preservando a quantidade ABSOLUTA', () => {
        const ficha = {
            mana: { base: 999999999, atual: 500000000, mFormas: 1.0 }, // limite=9, 9 dígitos exatos -> p=0
            forca: { base: 100 },
            poderes: [], inventario: [], passivas: [], seresSelados: [], combate: {}
        };

        const antes = escalaComFator(ficha, 'mana');
        const rawEquivalenteAntes = ficha.mana.atual * Math.pow(10, antes.p); // quantidade absoluta (unidade com fator)

        // Simula um crescimento ESTÁVEL de verdade (não uma Forma) empurrando o base pra 10 dígitos.
        simulaToggle(ficha, f => { f.mana.base = 9999999990; }, ['mana']);

        // Escala esperada = calcVitalScale(max*fator, key, estavel*fator).
        const depois = escalaComFator(ficha, 'mana');
        expect(depois.p).toBeGreaterThan(antes.p); // a escala realmente mudou (crescimento estável)

        // atual (na nova escala) * 10^p reconstitui a MESMA quantidade absoluta de antes (margem de floor).
        const rawEquivalenteDepois = ficha.mana.atual * Math.pow(10, depois.p);
        expect(Math.abs(rawEquivalenteDepois - rawEquivalenteAntes)).toBeLessThanOrEqual(Math.pow(10, depois.p));
    });

    it('sem cruzar fronteira de dígitos (números pequenos, sem compressão), comportamento idêntico ao já validado nas rodadas anteriores', () => {
        const ficha = { vida: { base: 100, atual: 80, mFormas: 1 }, forca: { base: 100 },
            poderes: [], inventario: [], passivas: [], seresSelados: [], combate: {} };
        simulaToggle(ficha, f => { f.vida.mFormas = 2; }, ['vida']); // 100 -> 200, sem cruzar fronteira
        expect(ficha.vida.atual).toBe(80); // continua exatamente igual, sem conversão de notação
    });

    // 🩸 "mana" de propósito aqui (não "vida"): desde que Vida ganhou o sistema de múltiplas Break
    // Bars de 100 milhões fixos (core/vitals.js > getTetoVida/calcularBarrasVida), o teto de "vida"
    // com base=100 (bem abaixo do limiar) virou SEMPRE 1 barra fixa de 100 milhões — não existe
    // mais nenhum cenário de "máximo genuinamente encolhe pra 100" pra clampar contra, já que
    // Formas nem entram na conta do teto de vida (só o máximo ESTÁVEL, que não mudou aqui: base
    // continua 100 nos dois momentos, só mFormas mudou). "mana" continua na escala genérica
    // antiga (calcVitalScale, teto = getMaximo() bruto), preservando o cenário original.
    it('desativar (máximo genuinamente encolhe, mesma escala) continua clampando exatamente no novo teto, nunca abaixo dele', () => {
        const ficha = { mana: { base: 100, atual: 200, mFormas: 2 }, forca: { base: 100 },
            poderes: [], inventario: [], passivas: [], seresSelados: [], combate: {} };
        simulaToggle(ficha, f => { f.mana.mFormas = 1; }, ['mana']); // 200 -> 100
        expect(ficha.mana.atual).toBe(100);
    });

    it('DUAS vitais cruzando fronteiras de dígitos DIFERENTES no mesmo toggle não se contaminam — cada uma usa seu próprio p/mxDisplay, isolada da outra', () => {
        const ficha = {
            // vida: limite=8. 99.999.999 (8 dígitos) -> ativar a Forma dobra pra 9 dígitos.
            vida: { base: 99999999, atual: 90000000, mFormas: 1.0 },
            // mana: limite=9. 999.999.999 (9 dígitos) -> ativar a MESMA Forma dobra pra 10 dígitos.
            mana: { base: 999999999, atual: 500000000, mFormas: 1.0 },
            forca: { base: 100 },
            seresSelados: [{ id: 's1', ativo: false, nome: 'Modo Duplo',
                efeitos: [
                    { atributo: 'vida', propriedade: 'mformas', valor: 2 },
                    { atributo: 'mana', propriedade: 'mformas', valor: 2 },
                ] }],
            inventario: [], passivas: [], poderes: [], combate: {}
        };

        // Quantidade ABSOLUTA (exibido * 10^p) na unidade com Multiplicador de Força — a escala p é a de
        // calcVitalScale(max*fator, key, estavel*fator), a mesma que a tela usa.
        const absoluto = (key) => {
            const { p, mxDisplay } = escalaComFator(ficha, key);
            return Math.min(ficha[key].atual, mxDisplay) * Math.pow(10, p);
        };
        const margem = (key) => Math.pow(10, escalaComFator(ficha, key).p);

        const vidaAntes = absoluto('vida');
        const manaAntes = absoluto('mana');

        const rawVida = getMaximo(ficha, 'vida');
        const rawMana = getMaximo(ficha, 'mana');
        simulaToggle(ficha, f => { f.seresSelados[0].ativo = true; }, ['vida', 'mana']);
        expect(getMaximo(ficha, 'vida')).toBeGreaterThan(rawVida);
        expect(getMaximo(ficha, 'mana')).toBeGreaterThan(rawMana);

        // Nenhuma das duas perde quantidade por causa da mudança de notação, cada uma na sua própria escala.
        expect(absoluto('vida')).toBeGreaterThanOrEqual(vidaAntes - margem('vida'));
        expect(absoluto('mana')).toBeGreaterThanOrEqual(manaAntes - margem('mana'));

        simulaToggle(ficha, f => { f.seresSelados[0].ativo = false; }, ['vida', 'mana']);

        // Ciclo completo (ativar+desativar) preserva a quantidade absoluta final de AMBAS (margem de floor).
        expect(Math.abs(absoluto('vida') - vidaAntes)).toBeLessThanOrEqual(margem('vida'));
        expect(Math.abs(absoluto('mana') - manaAntes)).toBeLessThanOrEqual(margem('mana'));
    });

    it('getMaximoSemFormas nunca lança e retorna 0 pra uma ficha vazia/sem o vital (fallback seguro pro cálculo de escala)', () => {
        expect(() => getMaximoSemFormas(null, 'vida')).not.toThrow();
        expect(getMaximoSemFormas(null, 'vida')).toBe(0);
        expect(getMaximoSemFormas({}, 'vida')).toBe(0);
        expect(getMaximoSemFormas({ vida: {} }, 'vida')).toBeGreaterThanOrEqual(0);
    });

    it('rescalarVitaisProporcional não lança e não altera nada quando a ficha é null/undefined', () => {
        expect(() => rescalarVitaisProporcional(null, {}, ['vida'])).not.toThrow();
        expect(() => rescalarVitaisProporcional(undefined, {}, ['vida'])).not.toThrow();
    });
});
