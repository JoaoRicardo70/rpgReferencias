// 📍 Áreas fixas no chão (core/auraTurno.js > `fixa`): grava o lugar quando o item é ligado (embaixo de quem usa ou do alvo escolhido),
// age em quem já está dentro (`aoAbrir`) e desliga o item quando as rodadas acabam. Desligou: o lugar some.
// Quem age: o app do dono para a própria ficha; para NPCs, o app do criador da mesa (o Co-Mestre só assume o que ficou sem dono por
// alguns segundos ou o que ele mesmo abriu). Montado em EfeitosDeFundo (qualquer aba).
import { useEffect, useRef, useState } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { enviarParaFeed, salvarFirebaseImediato, salvarFichaAlvoImediato } from '../services/firebase-sync';
import { aplicarAuraAoAbrir } from '../services/auraTurno';
import { auraNoChaoAcabou, normalizarAura, rolarTurnosDaAura } from '../core/auraTurno';
import { getRodada } from '../core/combateEstado';
import { getPosicaoEntidade } from '../core/alcance';
import { ehAlvoPersonagem, nomeAlvoPersonagem } from '../core/alvoCombate';
import { desligarPoderNoRascunho } from '../core/custoPorTurno';
import { habilidadeEhSecreta } from '../core/habilidadesPoder';
import { ocultoPara } from '../core/invocacao';
import { ehNpc } from '../core/tipoPersonagem';

export const ESPERA_CO_MESTRE_AURA_MS = 4000;
const doItem = (f, id) => (f.poderes || []).find(x => x && String(x.id) === String(id));
const temAreaFixa = (p) => !!(p && (p.auraNoChao || p.auraAlvo || (p.ativa && p.auraTurno && p.auraTurno.fixa === true)));

export default function useAurasNoChao() {
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const personagens = useStore(s => s.personagens);
    const cenario = useStore(s => s.cenario);
    const isMestre = useStore(s => s.isMestre);
    const userLogado = useStore(s => s.userLogado);
    const mesaCriador = useStore(s => s.mesaCriador);
    const esperandoCenario = useStore(s => s.esperandoCenario);
    const abertas = useRef(new Map()); // `${nome}|${id}` -> lugar gravado por este app: uma cópia remota antiga não faz abrir de novo
    const avisados = useRef(new Set());
    const primeiraVista = useRef(new Map());
    const [tique, setTique] = useState(0);
    const temporizador = useRef(null);
    useEffect(() => () => clearTimeout(temporizador.current), []);

    useEffect(() => {
        if (esperandoCenario) return; // sem o cenário da mesa não se sabe a cena nem a rodada: a área com prazo sumiria ao recarregar
        const st = useStore.getState();
        const cenaAtiva = (cenario && cenario.ativa) || 'default';
        const eu = sanitizarNome(meuNome || '');
        const souCriador = !!userLogado && userLogado === mesaCriador;
        const fichaDe = (nome) => (nome === eu ? minhaFicha : (personagens || {})[nome]);
        const controladas = [eu, ...(isMestre ? Object.keys(personagens || {}).filter(n => n !== eu && ehNpc(personagens[n])) : [])].filter(Boolean);

        controladas.forEach((nome) => {
            const ficha = fichaDe(nome);
            if (!ficha || !Array.isArray(ficha.poderes)) return;
            const propria = nome === eu;
            const mutar = (fn) => {
                if (!st.updateFichaAlvo(nome, fn)) return false;
                if (propria) salvarFirebaseImediato().catch(() => {}); else salvarFichaAlvoImediato(nome).catch(() => {});
                return true;
            };
            ficha.poderes.forEach((p) => {
                if (!p) return;
                const chave = `${nome}|${p.id}`;
                if (!temAreaFixa(p)) { abertas.current.delete(chave); primeiraVista.current.delete(chave); avisados.current.delete(chave); return; }
                const aura = normalizarAura(p.auraTurno);
                const noChao = p.auraNoChao;
                // Desligou, ou o item deixou de ter área fixa: o lugar some.
                if (!p.ativa || !aura || !aura.fixa) {
                    abertas.current.delete(chave); primeiraVista.current.delete(chave);
                    mutar((f) => { const x = doItem(f, p.id); if (x) { delete x.auraNoChao; delete x.auraAlvo; } });
                    return;
                }
                const secreto = habilidadeEhSecreta(p) || ocultoPara({ nome, ficha, tokensOcultos: cenario && cenario.tokensOcultos });
                const anunciar = (texto) => { if (!secreto) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto }); };

                if (!noChao) {
                    const minha = abertas.current.get(chave);
                    if (minha) { mutar((f) => { const x = doItem(f, p.id); if (x && x.ativa && !x.auraNoChao) x.auraNoChao = minha; }); return; }
                    if (!propria && !souCriador) {
                        const vista = primeiraVista.current.get(chave) || Date.now();
                        primeiraVista.current.set(chave, vista);
                        if (Date.now() - vista < ESPERA_CO_MESTRE_AURA_MS) {
                            clearTimeout(temporizador.current);
                            temporizador.current = setTimeout(() => setTique(t => t + 1), ESPERA_CO_MESTRE_AURA_MS);
                            return;
                        }
                    }
                    const naCena = (f) => { const pos = f && getPosicaoEntidade(f, cenaAtiva); return pos && (pos.cenaId || 'default') === cenaAtiva ? pos : null; };
                    // O alvo é o de QUEM LIGOU (anotado no item, core/auraTurno.js); sem anotação, o meu, só na minha ficha.
                    const mirado = aura.onde !== 'alvo' ? '' : (p.auraAlvo || (propria && ehAlvoPersonagem(st.alvoSelecionado) ? nomeAlvoPersonagem(st.alvoSelecionado) : ''));
                    const pos = (mirado && naCena(fichaDe(mirado))) || naCena(ficha);
                    if (!pos) {
                        if (propria && !avisados.current.has(chave)) {
                            avisados.current.add(chave);
                            st.adicionarAviso?.(`📍 ${p.nome}: coloque o seu personagem no Mapa da cena ativa para a área abrir.`, 'alerta');
                        }
                        return;
                    }
                    const turnos = rolarTurnosDaAura(aura);
                    const registro = {
                        cenaId: cenaAtiva, x: Number(pos.x) || 0, y: Number(pos.y) || 0, z: Number(pos.z) || 0, em: Date.now(), rodada: getRodada(cenario, cenaAtiva),
                        ...(turnos > 0 ? { turnos } : {}), ...(!propria && userLogado ? { controlador: userLogado } : {}),
                    };
                    let gravou = false;
                    mutar((f) => { const x = doItem(f, p.id); if (x && x.ativa && !x.auraNoChao) { x.auraNoChao = registro; gravou = true; } });
                    if (!gravou) return;
                    abertas.current.set(chave, registro);
                    anunciar(`📍 ${nome} abriu ${p.nome}: área de ${aura.raio} casa(s)${turnos > 0 ? ` por ${turnos} rodada(s)` : ''}.`);
                    if (aura.aoAbrir) aplicarAuraAoAbrir(propria ? meuNome : nome, { ...p, auraNoChao: registro });
                    return;
                }

                // NPC aberto pelo outro Mestre: o criador da mesa assume; o Co-Mestre não mexe.
                if (!propria && noChao.controlador && noChao.controlador !== userLogado) {
                    if (souCriador) mutar((f) => { const x = doItem(f, p.id); if (x && x.auraNoChao) x.auraNoChao.controlador = userLogado; });
                    return;
                }
                if (!abertas.current.has(chave)) abertas.current.set(chave, noChao);
                if (!auraNoChaoAcabou(noChao, getRodada(cenario, noChao.cenaId || 'default'))) return;
                abertas.current.delete(chave);
                if (mutar((f) => { desligarPoderNoRascunho(f, p.id); const x = doItem(f, p.id); if (x) { delete x.auraNoChao; delete x.auraAlvo; } })) anunciar(`📍 A área de ${p.nome} (${nome}) se desfez.`);
            });
        });
    }, [minhaFicha, meuNome, personagens, cenario, isMestre, userLogado, mesaCriador, esperandoCenario, tique]);
}
