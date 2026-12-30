import { itemAnulado } from '../../core/anulacao';
import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { dispararResultadoDoAcerto } from '../../services/gatilhosEventos';
import { abrirPedidoDeDefesa } from '../../services/escolhaDefesa';
import useStore from '../../stores/useStore';
import { acertoGarantidoPorExpansao } from '../../core/expansaoDominio';

// Mesma regra de stores/useStore.js > sanitizarNome (cópia local: o store é mockado pelos testes desta aba).
const chaveDoNome = (n) => (!n ? '' : String(n).replace(/[.#$\[\]\/]/g, '_').trim());
// 🔥 CORREÇÃO: `calcularCA` vinha de `../mapa/MapaFormContext`, uma cópia própria e desatualizada
// (sem o bônus de Ascensão de `getPoderDeLutaStatus` e sem os penalizantes/bônus de condições de
// `processarDefesaComCondicoes`) usada só pra checar a defesa de alvos ALIADOS num acerto em área --
// `combate/DefesaFormContext.jsx` já importa a versão canônica direto de `core/engine.js`; esta tela
// agora faz o mesmo, em vez de divergir.
import { calcularAcerto, calcularCA } from '../../core/engine';
import { getPoderesDefesa, getEfeitosDeClasse } from '../../core/attributes';
import { enviarParaFeed, salvarCenarioCompleto } from '../../services/firebase-sync';
import { alvoNoFiltro, comoCombatente } from '../../core/lados';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { resolverAlvoCombate, defesaEfetivaDoAlvo, idAlvoPersonagem, chavesDePlanosAbertosDaMesa } from '../../core/alvoCombate';
import { emPlanosDiferentes } from '../../core/planoExpansao';
import { ehNpc } from '../../core/tipoPersonagem';
import { getPosicaoEntidade } from '../../core/alcance';
import { getPoderParaDisputa, getPoderDoAlvo, resolverAcertoNoAlvo } from '../../core/disputaPoder';
import { golpeEquipado, limitePoderDoGolpe } from '../../core/classesMecanicas';
import { poderMuitoSuperior } from '../../core/forcaBruta';
import { assinaturaDoGolpe, desvantagemPorRepetir } from '../../core/golpeRepetido';
import { gastarAjudas, gastarBracoMorto } from '../../services/ajudar';

import { cores } from '../arsenal/ElementosFormContext';

const AcertoFormContext = createContext(null);

export const STATS_LIST = [
    { value: 'forca', label: 'Forca' }, { value: 'destreza', label: 'Destreza' }, { value: 'inteligencia', label: 'Inteligencia' },
    { value: 'sabedoria', label: 'Sabedoria' }, { value: 'energiaEsp', label: 'Energia Esp.' }, { value: 'carisma', label: 'Carisma' },
    { value: 'stamina', label: 'Stamina' }, { value: 'constituicao', label: 'Constituicao' },
];

export function useAcertoForm() {
    const ctx = useContext(AcertoFormContext);
    if (!ctx) return null;
    return ctx;
}

export function AcertoFormProvider({ children }) {
    // Ficha em foco: a minha, ou a da entidade que o Mestre está vendo na Ficha Definitiva.
    const { ficha: minhaFicha, updateFicha, nome: meuNome } = useFichaAtiva();
    const salvarFichaSilencioso = useCallSaveAtivo();
    const personagens = useStore(s => s.personagens);
    const setAbaAtiva = useStore(s => s.setAbaAtiva);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const alvoSelecionado = useStore(s => s.alvoSelecionado);
    const cenario = useStore(s => s.cenario);

    const [dados, setDados] = useState(1);
    const [faces, setFaces] = useState(20);
    const [usarProficiencia, setUsarProficiencia] = useState(false);
    const [bonus, setBonus] = useState(0);
    const [statsSelecionados, setStatsSelecionados] = useState(['destreza']);

    const [origemArea, setOrigemArea] = useState('alvo'); 
    const [coordLivreX, setCoordLivreX] = useState(0);
    const [coordLivreY, setCoordLivreY] = useState(0);
    const [alvoFiltro, setAlvoFiltro] = useState('todos'); 

    const vantagens = minhaFicha?.ataqueConfig?.vantagens || 0;
    const desvantagens = minhaFicha?.ataqueConfig?.desvantagens || 0;
    const profGlobal = parseInt(minhaFicha?.proficienciaBase) || 0;
    const bonusAcertoClasse = minhaFicha ? getPoderesDefesa(minhaFicha, 'bonus_acerto') : 0;

    const itensEquipados = useMemo(() => minhaFicha?.inventario ? minhaFicha.inventario.filter(i => i.equipado) : [], [minhaFicha?.inventario]);
    const armasEquipadas = useMemo(() => itensEquipados.filter(i => i.tipo === 'arma' || i.tipo === 'artefato'), [itensEquipados]);
    const tiposArmasEquipadas = useMemo(() => armasEquipadas.map(i => String(i.armaTipo || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "")), [armasEquipadas]);
    const efeitosClasse = useMemo(() => minhaFicha ? getEfeitosDeClasse(minhaFicha) : [], [minhaFicha]);

    const { bonusMaestriaArma, nomesMaestriaArma } = useMemo(() => {
        let bonus = 0; let nomes = [];
        efeitosClasse.forEach(ef => {
            let propNormalizada = (ef.propriedade || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            if (propNormalizada === 'proficiencia_arma') {
                const armaAlvo = (ef.atributo || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                if (tiposArmasEquipadas.includes(armaAlvo)) { bonus += (parseFloat(ef.valor) || 0); nomes.push(ef.atributo.trim().toUpperCase()); }
            }
        });
        return { bonusMaestriaArma: bonus, nomesMaestriaArma: nomes };
    }, [efeitosClasse, tiposArmasEquipadas]);

    // 🎯 Alvo do golpe: personagem de verdade ('pj:<nome>', core/alvoCombate.js).
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const souMestre = useStore(s => s.isMestre);
    const alvoAcerto = useMemo(
        () => resolverAlvoCombate(alvoSelecionado, { personagens, meuNome, divisorPoderMesa, fichaAtor: minhaFicha, atorEhMestre: souMestre }),
        [alvoSelecionado, personagens, meuNome, divisorPoderMesa, minhaFicha, souMestre]
    );

    useEffect(() => {
        const magiasEquipadas = (minhaFicha?.ataquesElementais || []).filter(m => m.equipado && !itemAnulado(minhaFicha, 'ataquesElementais', m.id));
        if (magiasEquipadas.length > 0 && magiasEquipadas[0].alvosAfetados) {
            setAlvoFiltro(magiasEquipadas[0].alvosAfetados);
        } else {
            setAlvoFiltro('todos');
        }
    }, [minhaFicha?.ataquesElementais]);

    const { distQuadrados, distReal, maxAlcance, maxArea, isForaDeAlcance, unidadeEscala, centroExplosao, duracaoZonaEfeito, elementoZona } = useMemo(() => {
        let dQ = 0; let dR = 0; let mA = 1; let mArea = 0; let fora = false; let unidade = 'm';
        let centro = null; let duracao = 0; let elemZ = 'Neutro';

        const cenaAtivaId = cenario?.ativa || 'default';
        const cenaAtual = cenario?.lista?.[cenaAtivaId] || { escala: 1.5, unidade: 'm' };
        const escala = cenaAtual.escala || 1.5;
        unidade = cenaAtual.unidade || 'm';

        const maxAlcanceArmas = armasEquipadas.length > 0 ? Math.max(...armasEquipadas.map(a => a.alcance || 1)) : 1;
        const maxAreaArmas = armasEquipadas.length > 0 ? Math.max(...armasEquipadas.map(a => a.areaQuad || a.area || 0)) : 0;
        const poderesAtivos = (minhaFicha?.poderes || []).filter(p => p.ativa && !itemAnulado(minhaFicha, 'poderes', p.id));
        const maxAlcancePoderes = poderesAtivos.length > 0 ? Math.max(...poderesAtivos.map(p => p.alcance || 1)) : 1;
        const maxAreaPoderes = poderesAtivos.length > 0 ? Math.max(...poderesAtivos.map(p => p.areaQuad || p.area || 0)) : 0;
        const magiasEquipadas = (minhaFicha?.ataquesElementais || []).filter(m => m.equipado && !itemAnulado(minhaFicha, 'ataquesElementais', m.id));
        const maxAlcanceMagias = magiasEquipadas.length > 0 ? Math.max(...magiasEquipadas.map(m => m.alcanceQuad || 1)) : 1;
        const maxAreaMagias = magiasEquipadas.length > 0 ? Math.max(...magiasEquipadas.map(m => m.areaQuad || 0)) : 0;

        mA = Math.max(maxAlcanceArmas, maxAlcancePoderes, maxAlcanceMagias);
        mArea = Math.max(maxAreaArmas, maxAreaPoderes, maxAreaMagias);
        
        if (magiasEquipadas.length > 0) {
            duracao = magiasEquipadas[0].duracaoZona || 0;
            elemZ = magiasEquipadas[0].elemento || 'Neutro';
        }

        if (origemArea === 'self') centro = minhaFicha?.posicao;
        else if (origemArea === 'alvo') centro = alvoAcerto?.posicao ? { ...alvoAcerto.posicao, cenaId: alvoAcerto.cenaId || alvoAcerto.posicao.cenaId } : undefined;
        else if (origemArea === 'livre') centro = { x: parseInt(coordLivreX) || 0, y: parseInt(coordLivreY) || 0, z: 0, cenaId: cenaAtivaId };

        if (centro && minhaFicha?.posicao) {
            const dx = Math.abs((minhaFicha.posicao.x || 0) - (centro.x || 0));
            const dy = Math.abs((minhaFicha.posicao.y || 0) - (centro.y || 0));
            const dz = Math.floor(Math.abs((minhaFicha.posicao.z || 0) - (centro.z || 0)) / escala);
            dQ = Math.max(dx, dy, dz);
            dR = dQ * escala;
            fora = dQ > mA;
            // 🗺️ Alvo/ponto em OUTRA cena (só quando as duas cenas são conhecidas) também está fora de alcance.
            if (origemArea === 'alvo' && alvoAcerto) {
                const posMinha = getPosicaoEntidade(minhaFicha, cenaAtivaId);
                const posAlvo = getPosicaoEntidade(alvoAcerto.ficha, cenaAtivaId);
                if (posMinha && posAlvo && posMinha.cenaId === cenaAtivaId && posAlvo.cenaId !== posMinha.cenaId) fora = true;
            }
        } else {
            fora = true;
        }

        return { distQuadrados: dQ, distReal: dR, maxAlcance: mA, maxArea: mArea, isForaDeAlcance: fora, unidadeEscala: unidade, centroExplosao: centro, duracaoZonaEfeito: duracao, elementoZona: elemZ };
    }, [alvoAcerto, minhaFicha?.posicao, minhaFicha?.poderes, minhaFicha?.ataquesElementais, cenario, armasEquipadas, origemArea, coordLivreX, coordLivreY]);

    const changeVantagem = useCallback((e) => { updateFicha(f => { if (!f.ataqueConfig) f.ataqueConfig = {}; f.ataqueConfig.vantagens = parseInt(e.target.value) || 0; }); salvarFichaSilencioso(); }, [updateFicha, salvarFichaSilencioso]);
    const changeDesvantagem = useCallback((e) => { updateFicha(f => { if (!f.ataqueConfig) f.ataqueConfig = {}; f.ataqueConfig.desvantagens = parseInt(e.target.value) || 0; }); salvarFichaSilencioso(); }, [updateFicha, salvarFichaSilencioso]);
    // 🎯 Indesviável/Imbloqueável só do golpe da vez (core/semDefesa.js): desmarca sozinho depois de rolar contra alguém.
    const [semDefesa, setSemDefesa] = useState({});
    const toggleStat = useCallback((value) => { setStatsSelecionados(prev => { if (prev.includes(value)) return prev.filter(v => v !== value); return [...prev, value]; }); }, []);

    const rolarAcerto = useCallback(() => {
        // 🛡️ Regra de PvP (core/alvoCombate.js): jogador x jogador só em combate.
        if (alvoAcerto && alvoAcerto.bloqueado) { alert(alvoAcerto.bloqueado); return; }
        // Sem alvo escolhido é uma rolagem livre (o botão diz "ROLAR ACERTO LIVRE"): nada a medir.
        const rolagemLivre = origemArea === 'alvo' && !alvoAcerto;
        if (isForaDeAlcance && origemArea !== 'self' && !rolagemLivre) { alert('Aviso: O alvo ou o Ponto de Explosão está fora do seu alcance!'); return; }

        const qD = Math.min(1000, Math.max(1, parseInt(dados) || 1)); const fD = Math.min(1000, Math.max(1, parseInt(faces) || 20)); const bon = parseInt(bonus) || 0; const prof = usarProficiencia ? profGlobal : 0;
        // 🩸 A vantagem do estado do alvo e a da surpresa entram em core/engine.js > calcularAcerto.
        const v = parseInt(vantagens) || 0; const d = parseInt(desvantagens) || 0;
        // Aviso discreto quando os tetos da rolagem (core/limiteDados.js) cortam o que foi pedido.
        if ((parseInt(dados) || 1) > 1000 || (parseInt(faces) || 20) > 1000 || Math.abs(v - d) > 20) adicionarAviso?.('Acerto: dados/faces limitados a 1000 e vantagem líquida a 20.', 'info');
        const sels = statsSelecionados.length > 0 ? statsSelecionados : ['destreza'];

        // Alvo único: as condições dos efeitos (alvo com estado, vida abaixo de...) são checadas nele; em área, sem alvo único, não valem.
        const alvoDaCondicao = (!(maxArea > 0 && centroExplosao) && alvoAcerto) ? alvoAcerto : null;
        // 🔂 Quem defende já conhece este golpe (core/golpeRepetido.js).
        const assinaturaGolpe = assinaturaDoGolpe(minhaFicha);
        const repetido = alvoDaCondicao ? desvantagemPorRepetir({ fichaAlvo: alvoDaCondicao.ficha, alvo: alvoDaCondicao.nome, atacante: meuNome, fichaAtacante: minhaFicha, assinatura: assinaturaGolpe, feed: useStore.getState?.()?.feedCombate }) : 0;
        const result = calcularAcerto({ qD, fD, prof, usarProf: usarProficiencia, bonus: bon, sels, minhaFicha, itensEquipados, vantagens: v, desvantagens: d + repetido, alvo: alvoDaCondicao, semDefesa, atacanteMuitoSuperior: () => poderMuitoSuperior(minhaFicha, alvoDaCondicao, divisorPoderMesa) });
        gastarBracoMorto(meuNome, minhaFicha);
        if (alvoDaCondicao) gastarAjudas(meuNome, minhaFicha, alvoDaCondicao.personagemNome);

        let alvosAtingidos = [];
        const cenaAtivaId = cenario?.ativa || 'default';
        const escala = cenario?.lista?.[cenaAtivaId]?.escala || 1.5;
        // ⚖️ A diferença de Poder soma ao Acerto por último (core/disputaPoder.js). Mesmo Poder do dano, sem o custo do golpe (ainda não conhecido aqui).
        const poderAtacante = getPoderParaDisputa(minhaFicha, divisorPoderMesa, { ...golpeEquipado(minhaFicha), vantagemLiquida: result.vantagemLiquida || 0, alvo: maxArea > 0 ? null : alvoDaCondicao });
        // Alvo único usa o acerto automático dele (com o 'quando' checado no alvo); em área, só o que não depende de um alvo escolhido.
        const automaticoDoGolpe = alvoDaCondicao ? !!result.acertoAutomatico : !!result.acertoAutomaticoGeral;
        // 🌀 Expansão de Domínio aberta: quem está dentro dela é acertado automaticamente.
        const fichaDoNome = (n) => (chaveDoNome(n) === chaveDoNome(meuNome || '') ? minhaFicha : (personagens || {})[n]);
        const limitePoder = limitePoderDoGolpe(minhaFicha);
        const resolverAlvo = (nome, defesa, poderAlvo, extras) => resolverAcertoNoAlvo({ nome, defesa, acertoTotal: result.acertoTotal, naturalD20: result.naturalD20 || null, acertoAutomatico: automaticoDoGolpe || acertoGarantidoPorExpansao(minhaFicha, fichaDoNome(nome), cenario), poderAtacante, limitePoder, poderAlvo, extras });

        if (maxArea > 0 && centroExplosao) {
            const verificarHit = (posicao, valorDefesa, nomeAlvo, poderAlvo, extras = {}) => {
                // 🌀 Quem está em outro plano (Expansão Especial) não é atingido pela área.
                if (!(souMestre && !ehNpc(minhaFicha)) && emPlanosDiferentes(minhaFicha, fichaDoNome(nomeAlvo), chavesDePlanosAbertosDaMesa())) return;
                const isSameScene = (posicao.cenaId || 'default') === (centroExplosao.cenaId || 'default');
                if (isSameScene) {
                    const dX = Math.abs(posicao.x - centroExplosao.x);
                    const dY = Math.abs(posicao.y - centroExplosao.y);
                    const dZ = Math.floor(Math.abs((posicao.z || 0) - (centroExplosao.z || 0)) / escala);
                    if (Math.max(dX, dY, dZ) <= maxArea) {
                        alvosAtingidos.push(resolverAlvo(nomeAlvo, valorDefesa, poderAlvo, extras));
                    }
                }
            };

            // 🛡️ Filtro de alvos RELATIVO ao atacante (core/lados.js): 'inimigos' = relação hostil, 'aliados' = aliada, 'todos' = todos.
            // Sem equipes configuradas: NPCs = inimigos; jogadores = aliados (como sempre).
            const atacanteLado = comoCombatente(minhaFicha);
            const passaNoFiltro = (dados) => alvoNoFiltro(cenario, atacanteLado, comoCombatente(dados), alvoFiltro);
            if (alvoFiltro === 'todos' || alvoFiltro === 'aliados' || alvoFiltro === 'inimigos') {
                if (minhaFicha.posicao && origemArea !== 'self' && passaNoFiltro(minhaFicha)) verificarHit(minhaFicha.posicao, calcularCA(minhaFicha, 'evasiva'), meuNome, getPoderParaDisputa(minhaFicha, divisorPoderMesa));
                Object.entries(personagens || {}).forEach(([n, f]) => { if (f.posicao && passaNoFiltro(f)) verificarHit(f.posicao, calcularCA(f, 'evasiva'), n, getPoderParaDisputa(f, divisorPoderMesa), ehNpc(f) ? { alvoId: idAlvoPersonagem(n) } : {}); });
            }
        } else if (alvoAcerto) {
            alvosAtingidos.push(resolverAlvo(alvoAcerto.nome, defesaEfetivaDoAlvo(alvoAcerto), getPoderDoAlvo(alvoAcerto), { alvoId: alvoSelecionado }));
        }

        if (alvosAtingidos.length > 0) setSemDefesa({});

        let idDaZonaCriada = null;

        // 🔥 REGISTO DA ZONA PERSISTENTE 🔥
        if (maxArea > 0 && duracaoZonaEfeito > 0 && centroExplosao) {
            idDaZonaCriada = Date.now();
            const hex = cores[elementoZona] || '#ff003c';
            let rgb = '255,0,60';
            if (hex.length === 7) {
                rgb = `${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)}`;
            }

            const novoCenario = JSON.parse(JSON.stringify(cenario || {}));
            if (!novoCenario.zonas) novoCenario.zonas = [];
            novoCenario.zonas.push({
                id: idDaZonaCriada,
                nome: `Zona de ${meuNome} (${elementoZona})`,
                elemento: elementoZona, // conta como elemento em volta de quem está dentro (core/elementosEmVolta.js)
                x: centroExplosao.x,
                y: centroExplosao.y,
                z: centroExplosao.z || 0,
                cenaId: centroExplosao.cenaId || 'default',
                raio: maxArea,
                rgb: rgb,
                duracao: duracaoZonaEfeito,
                danoAplicado: null, 
                danoOriginal: null, 
                multiplicadorOriginal: 1, 
                conjurador: meuNome, 
                alvosFiltro: alvoFiltro 
            });
            salvarCenarioCompleto(novoCenario);
        }

        const feedData = { tipo: 'acerto', ts: Date.now(), nome: meuNome, ...result, alvosArea: alvosAtingidos, areaEf: maxArea, zonaIdGerada: idDaZonaCriada, assinaturaGolpe };
        if (repetido > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔂 ${alvoDaCondicao.nome} já conhece este golpe: ${meuNome} ataca com desvantagem.` });
        // 🛡️ Com alvo, o resultado espera cada um escolher Esquiva ou Bloqueio (services/escolhaDefesa.js).
        if (abrirPedidoDeDefesa({ feedData, itens: alvosAtingidos, fichaAtacante: minhaFicha, poderAtacante, atacanteSouEu: true, alvoPrincipal: maxArea > 0 && centroExplosao ? { nome: '' } : null, semDefesa })) { setAbaAtiva('aba-log'); return; }
        enviarParaFeed(feedData);
        // 🔔 Gatilhos errou / inimigoErrou (core/gatilhos.js).
        const textosErro = dispararResultadoDoAcerto(alvosAtingidos, { atacanteSouEu: true, nomeAtacante: meuNome });
        if (textosErro.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${textosErro.join(' · ')}` });
        setAbaAtiva('aba-log');

    }, [adicionarAviso, isForaDeAlcance, origemArea, dados, faces, bonus, usarProficiencia, profGlobal, vantagens, desvantagens, statsSelecionados, semDefesa, minhaFicha, itensEquipados, maxArea, centroExplosao, alvoFiltro, personagens, meuNome, alvoAcerto, duracaoZonaEfeito, elementoZona, cenario, setAbaAtiva, divisorPoderMesa, souMestre]);

    const value = useMemo(() => ({
        dados, setDados, faces, setFaces, usarProficiencia, setUsarProficiencia, bonus, setBonus,
        statsSelecionados, vantagens, desvantagens, profGlobal, bonusAcertoClasse,
        itensEquipados, armasEquipadas, tiposArmasEquipadas, efeitosClasse, bonusMaestriaArma, nomesMaestriaArma,
        alvoAcerto, alvoSelecionado, distQuadrados, distReal, maxAlcance, maxArea, isForaDeAlcance, unidadeEscala,
        origemArea, setOrigemArea, coordLivreX, setCoordLivreX, coordLivreY, setCoordLivreY, alvoFiltro, setAlvoFiltro,
        changeVantagem, changeDesvantagem, toggleStat, rolarAcerto, semDefesa, setSemDefesa,
    }), [
        dados, faces, usarProficiencia, bonus, statsSelecionados, vantagens, desvantagens, profGlobal, bonusAcertoClasse,
        itensEquipados, armasEquipadas, tiposArmasEquipadas, efeitosClasse, bonusMaestriaArma, nomesMaestriaArma,
        alvoAcerto, alvoSelecionado, distQuadrados, distReal, maxAlcance, maxArea, isForaDeAlcance, unidadeEscala,
        origemArea, coordLivreX, coordLivreY, alvoFiltro, changeVantagem, changeDesvantagem, toggleStat, rolarAcerto, semDefesa,
    ]);

    return <AcertoFormContext.Provider value={value}>{children}</AcertoFormContext.Provider>;
}