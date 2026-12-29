// 🌀 Expansões de Domínio (core/expansaoDominio.js): abre a área no Mapa quando o item é ligado, aplica os efeitos nos inimigos que
// estão dentro (ou que entram depois, uma vez por inimigo) e desfaz a Expansão no fim da cena ou na derrota do usuário.
// Quem age: o app do dono para a própria ficha; para NPCs, o app do Mestre (o criador da mesa primeiro; o Co-Mestre só assume
// uma Expansão que ele mesmo abriu ou que ficou sem dono por alguns segundos). Montado em EfeitosDeFundo (qualquer aba).
import { useEffect, useRef, useState } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso, salvarFichaAlvoSilencioso, salvarFirebaseImediato, salvarFichaAlvoImediato } from '../services/firebase-sync';
import { aplicarEfeitosDaHabilidade, habilidadeAgride } from '../services/habilidadesEfeitos';
import { getPoderDeEntidade } from '../core/disputaPoder';
import { getPosicaoEntidade } from '../core/alcance';
import { relacaoEntre, equipeDe } from '../core/lados';
import { ehNpc } from '../core/tipoPersonagem';
import { ehNomeFantasma } from '../core/ilusoes';
import { desligarPoderNoRascunho } from '../core/custoPorTurno';
import { habilidadeDoItem, normalizarDireto } from '../core/usoDireto';
import { barreiraInicial, barreiraQuebrada, vidaDoTotem, fichaDoTotem, nomeDoTotem } from '../core/barreiraExpansao';
import { getVidaMaxExibidaFicha } from '../core/danoProporcional';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';
import { criarTotem, removerTotem, apagarTentativasDe, marcarNoPlano } from '../services/expansaoAcoes';
import { planoDe, chavesDePlanosAbertos } from '../core/planoExpansao';
import { ehExpansao, normalizarExpansao, raioDaExpansao, poderMedioJogadores, motivoDeFim, novosDentro, sanitizar, protegidoPorDominioSimples, expansoesAbertas, resolverDisputa, chaveDaExpansao, colideComExpansaoDe, posicaoDentro, escalaDaCena } from '../core/expansaoDominio';

export const ESPERA_CO_MESTRE_EXPANSAO_MS = 4000;
// Por que a barreira (Fechada) ou o Totem (Aberta) desfaz a Expansão ('' = continua). `totensVistos` = Totens já vistos na mesa
// nesta sessão: só um Totem que JÁ apareceu e sumiu conta como destruído (recarregar a página ou a mesa ainda carregando não desfaz nada).
function motivoDaEstrutura(config, ativa, todas, totensVistos) {
    if (config.tipo === 'fechada' && barreiraQuebrada(ativa.barreira)) return 'a barreira quebrou';
    if (config.tipo === 'aberta' && ativa.totem) {
        const chave = sanitizar(ativa.totem);
        const totem = todas[chave];
        // Visto POR ABERTURA (`em`): reabrir a mesma Expansão gera o mesmo nome de Totem e não pode herdar o "já vi" da anterior.
        const marca = `${chave}|${ativa.em}`;
        if (totem) totensVistos.add(marca);
        if (totem && totem.vida && Number(totem.vida.atual) <= 0) return 'o Totem foi destruído';
        if (!totem && totensVistos.has(marca)) return 'o Totem foi destruído';
    }
    return '';
}

// Lado a lado, o menor `atual` (golpes só diminuem): uma cópia remota antiga não desfaz dano na barreira guardada.
function barreiraMaisGasta(a, b) {
    if (!a || !b) return b || a || null;
    const menor = (x, y) => ({ ...y, atual: Math.min(Number(x && x.atual), Number(y && y.atual)) });
    return { ...b, dentro: menor(a.dentro, b.dentro), fora: menor(a.fora, b.fora) };
}

const temEfeitos = (hab) => !!(hab && (habilidadeAgride(hab) || (hab.suporte && ((hab.suporte.buffs || []).length || hab.suporte.cura || hab.suporte.escudo || hab.suporte.restaura))));

export default function useExpansoesDeDominio() {
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const personagens = useStore(s => s.personagens);
    const cenario = useStore(s => s.cenario);
    const isMestre = useStore(s => s.isMestre);
    const userLogado = useStore(s => s.userLogado);
    const mesaCriador = useStore(s => s.mesaCriador);
    const esperandoCenario = useStore(s => s.esperandoCenario);
    const avisados = useRef(new Set());
    // Guardas desta sessão: uma cópia remota antiga (antes da gravação chegar ao servidor) não pode reabrir a Expansão nem repetir os efeitos.
    const abertas = useRef(new Map()); // `${nome}|${id}` -> registro que este app abriu
    const aplicados = useRef(new Set()); // `${nome}|${id}|${em}|${alvo}`
    const totensVistos = useRef(new Set());
    const remarcados = useRef(new Map()); // `${plano}|${nome}` -> última vez que regravou a marca
    const primeiraVista = useRef(new Map()); // NPC: quando o Co-Mestre viu a Expansão ligada sem área pela primeira vez
    const [tique, setTique] = useState(0); // refaz a checagem depois da espera do Co-Mestre
    const temporizador = useRef(null);
    useEffect(() => () => clearTimeout(temporizador.current), []);

    useEffect(() => {
        if (esperandoCenario) return; // com o cenário padrão, "a cena acabou" desfaria a Expansão ao recarregar a página
        const st = useStore.getState();
        const cenaAtiva = (cenario && cenario.ativa) || 'default';
        const eu = sanitizarNome(meuNome || '');
        const todas = { ...(personagens || {}), ...(eu && minhaFicha ? { [eu]: minhaFicha } : {}) };
        const divisor = st.divisorPoderMesa;
        const souCriador = !!userLogado && userLogado === mesaCriador;
        const controladas = [eu, ...(isMestre ? Object.keys(personagens || {}).filter(n => n !== eu && ehNpc(personagens[n])) : [])].filter(Boolean);

        controladas.forEach((nome) => {
            const ficha = todas[nome];
            if (!ficha || !Array.isArray(ficha.poderes)) return;
            const propria = nome === eu;
            // Abrir, fechar e marcar quem já foi atingido grava na hora (sem debounce): é o que impede a repetição em outro app.
            const mutar = (fn) => {
                if (!st.updateFichaAlvo(nome, fn)) return false;
                if (propria) salvarFirebaseImediato().catch(() => {}); else salvarFichaAlvoImediato(nome).catch(() => {});
                return true;
            };
            const doItem = (f, id) => (f.poderes || []).find(x => x && String(x.id) === String(id));

            ficha.poderes.forEach((p) => {
                if (!ehExpansao(p)) return;
                const chave = `${nome}|${p.id}`;
                // Desligada com a área ainda registrada: limpa.
                if (!p.ativa) {
                    if (p.expansaoAtiva) {
                        if (p.expansaoAtiva.totem) removerTotem(p.expansaoAtiva.totem);
                        if (p.expansaoAtiva.plano) (p.expansaoAtiva.isolados || []).forEach(n => marcarNoPlano(n, null, p.expansaoAtiva.plano));
                        apagarTentativasDe(nome, p.id);
                        mutar((f) => { const x = doItem(f, p.id); if (x) delete x.expansaoAtiva; });
                    }
                    avisados.current.delete(chave);
                    primeiraVista.current.delete(chave);
                    abertas.current.delete(chave);
                    return;
                }
                const ativa = p.expansaoAtiva;
                // NPC aberto por outro Mestre: não é comigo (o criador da mesa pode assumir, ex.: o Co-Mestre saiu).
                if (!propria && ativa && ativa.controlador && ativa.controlador !== userLogado) {
                    if (!souCriador || !userLogado) return;
                    // O criador assume: grava o próprio login, e o app do Co-Mestre deixa de agir nesta Expansão.
                    mutar((f) => { const x = doItem(f, p.id); if (x && x.expansaoAtiva) x.expansaoAtiva.controlador = userLogado; });
                    return;
                }

                if (!ativa) {
                    // Eu já abri: a área sumiu por uma cópia remota antiga. Devolve o mesmo registro, sem novo aviso.
                    const minha = abertas.current.get(chave);
                    if (minha) { mutar((f) => { const x = doItem(f, p.id); if (x && x.ativa && !x.expansaoAtiva) x.expansaoAtiva = minha; }); return; }
                    if (!propria && !souCriador) {
                        const vista = primeiraVista.current.get(chave) || Date.now();
                        primeiraVista.current.set(chave, vista);
                        if (Date.now() - vista < ESPERA_CO_MESTRE_EXPANSAO_MS) {
                            clearTimeout(temporizador.current);
                            temporizador.current = setTimeout(() => setTique(t => t + 1), ESPERA_CO_MESTRE_EXPANSAO_MS);
                            return;
                        }
                    }
                    const pos = getPosicaoEntidade(ficha, cenaAtiva);
                    if (!pos || (pos.cenaId && pos.cenaId !== cenaAtiva)) {
                        if (!avisados.current.has(chave) && propria) {
                            avisados.current.add(chave);
                            st.adicionarAviso?.(`🌀 ${p.nome}: coloque o seu personagem no Mapa da cena ativa para a Expansão se abrir.`, 'alerta');
                        }
                        return;
                    }
                    const config = normalizarExpansao(p.expansao);
                    const media = poderMedioJogadores(todas, f => getPoderDeEntidade(f, divisor));
                    const poderAoAbrir = getPoderDeEntidade(ficha, divisor);
                    const raio = raioDaExpansao(config, poderAoAbrir, media);
                    // `poder`: o Poder Calculado no momento de abrir, usado na Disputa (estável e igual em todos os apps).
                    const registro = { cenaId: cenaAtiva, x: Number(pos.x) || 0, y: Number(pos.y) || 0, z: Number(pos.z) || 0, raio, em: Date.now(), atingidos: [nome], ...(Number(poderAoAbrir) > 0 ? { poder: Number(poderAoAbrir) } : {}), ...(!propria && userLogado ? { controlador: userLogado } : {}) };
                    // ⚔️ Abrir dentro de uma Expansão muito mais forte (1,5x): nem chega a abrir.
                    const antesDeAbrir = config.tipo === 'especial' ? { sobrepujadaPor: null } : resolverDisputa({ dono: nome, ficha, poder: p, ativa: registro }, expansoesAbertas(todas, cenaAtiva), f => getPoderDeEntidade(f, divisor));
                    if (antesDeAbrir.sobrepujadaPor) {
                        let desligou = false;
                        mutar((f) => { desligou = desligarPoderNoRascunho(f, p.id); });
                        if (desligou) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🌀 ${nome} tentou abrir a Expansão ${p.nome}, mas ela foi sobrepujada pela Expansão ${antesDeAbrir.sobrepujadaPor.poder.nome} de ${antesDeAbrir.sobrepujadaPor.dono}.` });
                        return;
                    }
                    // 🧱 Fechada: barreira de dois lados. 🗿 Aberta: o Totem nasce no centro, com metade da Vida máxima do usuário.
                    if (config.tipo === 'fechada') registro.barreira = barreiraInicial(getVidaMaxExibidaFicha(ficha) || 1, config.invertida);
                    let totem = null;
                    if (config.tipo === 'aberta') {
                        let chaveTotem = sanitizar(nomeDoTotem(nome, p.nome));
                        for (let i = 2; todas[chaveTotem] && i < 50; i += 1) chaveTotem = sanitizar(`${nomeDoTotem(nome, p.nome).slice(0, 45)} ${i}`);
                        totem = { chave: chaveTotem, ficha: fichaDoTotem({ dono: nome, nomePoder: p.nome, poderId: p.id, vida: vidaDoTotem(getVidaMaxBrutaNpc(ficha) || 2), equipe: equipeDe(ficha, cenario), cenaId: cenaAtiva, pos }) };
                        registro.totem = chaveTotem;
                    }
                    // 🌀 Especial (Alma): o usuário e os escolhidos dentro da área vão para um plano à parte na mesma cena (core/planoExpansao.js).
                    // Inimigos sempre; aliados e neutros só se a Expansão mandar. Totens e ilusões ficam de fora.
                    if (config.tipo === 'especial') {
                        const escalaCena = escalaDaCena(cenario, cenaAtiva);
                        const planosAbertos = chavesDePlanosAbertos(todas);
                        const levar = (n, f) => {
                            // Quem já está no plano de outra Expansão aberta fica onde está.
                            if (n === nome || ehNomeFantasma(n) || !f || f.totemDe || planoDe(f, planosAbertos)) return false;
                            const posAlvo = getPosicaoEntidade(f, cenaAtiva);
                            if (!posAlvo || (posAlvo.cenaId && posAlvo.cenaId !== cenaAtiva) || !posicaoDentro(registro, posAlvo, escalaCena)) return false;
                            const rel = relacaoEntre(cenario, ficha, f);
                            return rel === 'hostil' || (rel === 'aliada' && config.levarAliados) || (rel === 'neutra' && config.levarNeutros);
                        };
                        registro.plano = chaveDaExpansao(p, registro);
                        registro.isolados = [nome, ...Object.keys(todas).filter(n => levar(n, todas[n]))];
                    }
                    let gravou = false;
                    mutar((f) => { const x = doItem(f, p.id); if (x && x.ativa && !x.expansaoAtiva) { x.expansaoAtiva = registro; gravou = true; } });
                    if (gravou) {
                        abertas.current.set(chave, registro);
                        if (totem) criarTotem(totem.chave, totem.ficha);
                        if (registro.plano) {
                            const marca = { chave: registro.plano, dono: nome, nome: p.nome || '' };
                            // Conta como regravada agora: a reconciliação só tenta de novo daqui a 5 s.
                            registro.isolados.forEach((n) => { remarcados.current.set(`${registro.plano}|${n}`, Date.now()); marcarNoPlano(n, marca); });
                        }
                        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: registro.plano ? `🌀 ${nome} abriu a Expansão de Domínio: ${p.nome}! ${registro.isolados.length > 1 ? `${registro.isolados.filter(n => n !== nome).join(', ')} foi(ram) levado(s) para outro plano junto com ${nome}.` : `Ninguém foi levado junto.`}` : `🌀 ${nome} abriu a Expansão de Domínio: ${p.nome}!` });
                    }
                    return;
                }

                // 🌀 Plano: quem está na lista e ficou sem a marca (gravação que falhou, ficha que chegou depois) recebe de novo, no
                // máximo a cada 5 s. Quem já está no plano de OUTRA Expansão aberta não é puxado de volta.
                if (ativa.plano) {
                    const planosAbertos = chavesDePlanosAbertos(todas);
                    const marca = { chave: ativa.plano, dono: nome, nome: p.nome || '' };
                    (ativa.isolados || []).forEach((n) => {
                        const f = todas[n];
                        if (!f || planoDe(f, planosAbertos)) return;
                        const k = `${ativa.plano}|${n}`;
                        if (Date.now() - (remarcados.current.get(k) || 0) < 5000) return;
                        remarcados.current.set(k, Date.now());
                        marcarNoPlano(n, marca);
                    });
                }

                // A restauração usa a barreira mais golpeada que já se viu desta mesma abertura.
                const guardada = abertas.current.get(chave);
                if (guardada && guardada.em === ativa.em) abertas.current.set(chave, { ...ativa, barreira: barreiraMaisGasta(guardada.barreira, ativa.barreira) });
                // ⚔️ Disputa com as outras Expansões abertas que cruzam a área: a mais fraca (1,5x) se desfaz; parecidas colidem.
                const abertasCena = expansoesAbertas(todas, ativa.cenaId);
                const minha = abertasCena.find(e => e.poder === p) || { dono: nome, ficha, poder: p, ativa };
                const disputa = resolverDisputa(minha, abertasCena, f => getPoderDeEntidade(f, divisor));
                const motivoDisputa = disputa.sobrepujadaPor ? `foi sobrepujada pela Expansão ${disputa.sobrepujadaPor.poder.nome} de ${disputa.sobrepujadaPor.dono}` : '';
                const motivo = motivoDeFim(ficha, p, cenaAtiva) || motivoDaEstrutura(normalizarExpansao(p.expansao), ativa, todas, totensVistos.current) || motivoDisputa;
                if (motivo) {
                    abertas.current.delete(chave);
                    if (ativa.totem) removerTotem(ativa.totem);
                    if (ativa.plano) (ativa.isolados || []).forEach(n => marcarNoPlano(n, null, ativa.plano));
                    apagarTentativasDe(nome, p.id);
                    if (mutar((f) => { desligarPoderNoRascunho(f, p.id); const x = doItem(f, p.id); if (x) delete x.expansaoAtiva; })) {
                        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🌀 A Expansão de Domínio ${p.nome} se desfez: ${motivo}.` });
                    }
                    return;
                }

                const colisaoAntes = [...(ativa.colisao || [])].sort();
                if (colisaoAntes.join(',') !== disputa.colisao.join(',')) {
                    mutar((f) => { const x = doItem(f, p.id); if (x && x.expansaoAtiva) x.expansaoAtiva.colisao = disputa.colisao; });
                    const guardadaAgora = abertas.current.get(chave);
                    if (guardadaAgora && guardadaAgora.em === ativa.em) abertas.current.set(chave, { ...guardadaAgora, colisao: disputa.colisao });
                    // Uma linha por colisão nova (só um dos dois apps anuncia: o da chave menor).
                    const minhaChave = chaveDaExpansao(p, ativa);
                    disputa.colisao.filter(c => !colisaoAntes.includes(c) && minhaChave < c).forEach((c) => {
                        const outra = abertasCena.find(e => chaveDaExpansao(e.poder, e.ativa) === c);
                        if (outra) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `⚔️ As fronteiras das Expansões ${p.nome} (${nome}) e ${outra.poder.nome} (${outra.dono}) colidem!` });
                    });
                }

                // Inimigos dentro que ainda não receberam os efeitos de entrada.
                const config = normalizarExpansao(p.expansao);
                const hab = config.efeitosInimigos ? habilidadeDoItem({ ...p, direto: normalizarDireto(config.efeitosInimigos) }) : null;
                if (!temEfeitos(hab)) return;
                const marca = (alvo) => `${chave}|${ativa.em}|${sanitizar(alvo)}`;
                // Em colisão (pela disputa calculada AGORA ou pela que o outro app gravou): o dono da outra Expansão não recebe os efeitos.
                const chavesEmColisao = new Set(disputa.colisao);
                const colideAgora = (f) => (f && Array.isArray(f.poderes) ? f.poderes : []).some(q => ehExpansao(q) && q.ativa && q.expansaoAtiva && chavesEmColisao.has(chaveDaExpansao(q, q.expansaoAtiva)));
                const novos = novosDentro(ativa, todas, cenario, (n, f) => n !== nome && !ehNomeFantasma(n) && !aplicados.current.has(marca(n)) && !protegidoPorDominioSimples(f) && !colideAgora(f) && !colideComExpansaoDe(p, f) && relacaoEntre(cenario, ficha, f) === 'hostil');
                if (novos.length === 0) return;
                novos.forEach(n => aplicados.current.add(marca(n)));
                const gravou = mutar((f) => {
                    const x = doItem(f, p.id);
                    if (!x || !x.expansaoAtiva) return;
                    x.expansaoAtiva.atingidos = [...new Set([...(x.expansaoAtiva.atingidos || []), ...novos])];
                });
                if (!gravou) return;
                const usuario = {
                    nome,
                    updateFicha: (fn) => st.updateFichaAlvo(nome, fn),
                    salvar: () => (propria ? salvarFichaSilencioso() : salvarFichaAlvoSilencioso(nome)),
                };
                const { textos, textosMestre, avisosEnergia } = aplicarEfeitosDaHabilidade({ hab, poder: p, alvos: novos, usuario });
                const linha = `🌀 A Expansão ${p.nome} de ${nome} atingiu ${novos.join(', ')}${textos.length ? `: ${textos.join(' · ')}` : ''}`;
                enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: linha, ...(textosMestre.length ? { textoMestre: textosMestre.join(' · ') } : {}), ...(avisosEnergia ? { avisosEnergia } : {}) });
            });
        });
    }, [minhaFicha, meuNome, personagens, cenario, isMestre, userLogado, mesaCriador, tique]);
}
