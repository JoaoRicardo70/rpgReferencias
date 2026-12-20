// ==========================================
// 🗣️ VOZ DA SEXTA-FEIRA — um só "alto-falante" para o app inteiro (Web Speech API do navegador, sem custo).
//
// - falar(texto): fala a resposta inteira, frase a frase.
// - comecarFalaGradual(): fala enquanto a resposta chega pelo streaming (acrescentar(parcial) → terminar(final)).
// - pararVoz(): cala na hora. estaFalando(): ainda tem frase na fila?
// - assinarFimDaFala(fn): avisa quando ela começa a falar ('inicio'), termina tudo ('fim') ou é interrompida ('parada') — o modo conversa do
//   microfone usa isso para voltar a ouvir. Sem voz no navegador, avisa 'fim' logo (a conversa não trava).
// A lógica de frases mora em core/falaGradual.js; a escolha da voz em core/vozSexta.js.
// ==========================================
import { configurarFalaSexta } from '../core/vozSexta';
import { fracaoVolumeSexta, fracaoVelocidadeSexta } from '../core/configuracoes';
import { markdownParaTextoFalado } from '../core/markdownSexta';
import { dividirEmFrases, frasesNovas, restoParaFalar } from '../core/falaGradual';

const ouvintes = new Set();
let pendentes = 0; // frases na fila do navegador
let geracao = 0; // muda a cada pararVoz(): frases de uma fala antiga não contam mais

const sintese = () => (typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null);

export const temVoz = () => !!sintese();

function avisar(motivo) {
    ouvintes.forEach((fn) => { try { fn(motivo); } catch (e) { /* ouvinte quebrado não derruba a voz */ } });
}

export function assinarFimDaFala(fn) {
    ouvintes.add(fn);
    return () => ouvintes.delete(fn);
}

export function estaFalando() { return pendentes > 0; }

export function pararVoz() {
    const s = sintese();
    const falava = pendentes > 0;
    geracao++;
    pendentes = 0;
    try { s?.cancel(); } catch (e) { /* sem voz */ }
    if (falava) avisar('parada');
}

function enfileirar(frases) {
    const s = sintese();
    if (!s || !frases.length) return;
    const minha = geracao;
    const comecou = pendentes === 0;
    const vozes = s.getVoices?.() || [];
    frases.forEach((frase) => {
        const fala = new window.SpeechSynthesisUtterance(frase);
        configurarFalaSexta(fala, vozes, fracaoVolumeSexta(), fracaoVelocidadeSexta());
        const acabou = () => {
            if (minha !== geracao) return;
            pendentes = Math.max(0, pendentes - 1);
            if (pendentes === 0) avisar('fim');
        };
        fala.onend = acabou;
        fala.onerror = acabou;
        pendentes++;
        try { s.speak(fala); } catch (e) { acabou(); }
    });
    if (comecou && pendentes > 0 && minha === geracao) avisar('inicio');
}

// Fala um texto (markdown) do começo, calando o que estava sendo falado.
export function falar(texto) {
    pararVoz();
    const frases = dividirEmFrases(markdownParaTextoFalado(texto));
    if (!sintese() || !frases.length) { avisar('fim'); return false; }
    enfileirar(frases);
    return true;
}

// Fala enquanto a resposta chega. `acrescentar(parcial)` a cada pedaço do streaming; `terminar(final)` no fim.
export function comecarFalaGradual() {
    pararVoz();
    const minha = geracao;
    let consumido = 0;
    let falado = '';
    let terminou = false;
    return {
        acrescentar(parcial) {
            if (terminou || minha !== geracao) return;
            const r = frasesNovas(parcial, consumido, falado);
            consumido = r.consumido;
            falado = r.falado;
            enfileirar(r.frases);
        },
        terminar(final) {
            if (terminou) return;
            terminou = true;
            if (minha !== geracao) return;
            enfileirar(restoParaFalar(final, consumido, falado));
            if (!sintese() || pendentes === 0) avisar('fim');
        },
    };
}

// Pede a lista de vozes cedo: o Chrome só a carrega depois do primeiro getVoices().
try { sintese()?.getVoices?.(); } catch (e) { /* sem voz */ }
