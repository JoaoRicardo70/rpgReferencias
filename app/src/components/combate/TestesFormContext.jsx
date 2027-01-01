import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { aplicarVantagemGarantida } from '../../core/vantagemGarantida';
import { desvantagemNaResistencia } from '../../core/expansaoPenalidades';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { baseDoTeste, nivelDeProficiencia } from '../../core/testesFicha';
import { desvantagemParaDetectar } from '../../core/deteccao';
import { alternarAcao, getAcoesExibicao, getCreditoAcaoSegurada, resolverTipoAGastar, ROTULO_ACAO } from '../../core/acoes';
import { resolverAlvoCombate } from '../../core/alvoCombate';
import { modificadorDezena } from '../../core/utils';
import { rolarDadosComVantagem } from '../../core/engine';
import { modificadoresDeEstados } from '../../core/condicoes';
import { valoresDeEfeitos, montarContextoDeCombate } from '../../core/efeitosCondicionais';
import { SAVES, SKILLS, rotuloDoAtributoDeTeste, testePorId, IDS_DE_TESTE } from '../../core/listaDeTestes';

// A lista mora em core/listaDeTestes.js (o teste resistido dos estados também a usa).
export { SAVES, SKILLS };

const TestesFormContext = createContext(null);

export function useTestesForm() {
    const ctx = useContext(TestesFormContext);
    if (!ctx) return null;
    return ctx;
}

export function TestesFormProvider({ children }) {
    // Ficha em foco: a minha, ou a da entidade que o Mestre está vendo na Ficha Definitiva.
    const { ficha: minhaFicha, updateFicha, nome: meuNome } = useFichaAtiva();
    const salvarFichaSilencioso = useCallSaveAtivo();
    const setAbaAtiva = useStore(s => s.setAbaAtiva);

    const [dadosConfig, setDadosConfig] = useState(1);
    const [facesConfig, setFacesConfig] = useState(20);
    const [bonusConfig, setBonusConfig] = useState(0);
    const [filtro, setFiltro] = useState('');
    // Opções da próxima rolagem: usar o modificador de outro teste ('' = o próprio) e a Ação que o teste gasta ('' = nenhuma).
    const [usarModDe, setUsarModDe] = useState('');
    const [acaoGasta, setAcaoGasta] = useState('');

    const profGlobal = parseInt(minhaFicha.proficienciaBase) || 0;

    // 🔥 CORREÇÃO: recebia o valor CRU de `ficha[attr]?.base` e extraía os 2 primeiros dígitos "na
    // unha" (substring), o que (a) nunca somava o bônus oculto de Ascensão que TODAS as outras
    // rolagens (Acerto/Evasiva/Resistência, core/engine.js > calcularCA/getPoderDeLutaStatus) já
    // recebem, deixando Perícias/Testes de Resistência sem escalar com Ascensão; e (b) divergia
    // numericamente do algoritmo canônico pra valores de 3+ dígitos exibidos (ver
    // core/utils.js > pegarDoisPrimeirosDigitos: acima de 1000 ele usa n/1000, não os 2 primeiros
    // caracteres da string). Agora usa exatamente os mesmos dois helpers que calcularCA usa pra
    // Evasiva/Resistência (isRaw=true: base + Ascensão, sem outros buffs).
    // 🩹 Teste de Perícia/Resistência usa só a DEZENA do atributo (120 -> +12, 128 -> +12), sem a
    // Ascensão oculta: o bônus não estoura. Acerto/Evasiva/Resistência de combate seguem em core/engine.js.
    const getModificadorDoisDigitos = useCallback((attrKey) => {
        return modificadorDezena(baseDoTeste(minhaFicha, attrKey));
    }, [minhaFicha]);

    // 🎲 d20 PURO: sem atributo, proficiência nem bônus — só o dado, direto no feed.
    const rolarD20Puro = useCallback(() => {
        const r = Math.floor(Math.random() * 20) + 1;
        let stringDados = `[<strong>${r}</strong>]`;
        if (r === 20) stringDados += ' (CRITICO!)';
        if (r === 1) stringDados = '[<strong style="color:#ff003c;">1</strong>] (FALHA CRITICA!)';
        enviarParaFeed({
            tipo: 'skill',
            nome: meuNome,
            nomeTeste: 'd20 Puro',
            atributoAlvo: 'puro',
            total: r,
            detalheCalc: `Dados: ${stringDados} <br/> Sem modificadores`
        });
        setAbaAtiva('aba-log');
    }, [meuNome, setAbaAtiva]);

    const rolarDado = useCallback((qtd, faces) => {
        let sum = 0;
        let rolls = [];
        for (let i = 0; i < qtd; i++) {
            const r = Math.floor(Math.random() * faces) + 1;
            rolls.push(r);
            sum += r;
        }
        return { sum, details: rolls };
    }, []);

    const toggleProf = useCallback((id) => {
        updateFicha(f => {
            if (!f.proficiencias) f.proficiencias = {};
            const cur = f.proficiencias[id] || 0;
            f.proficiencias[id] = (cur + 1) % 3;
        });
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso]);

    // Marcada aqui ou dada por um efeito de Expertise: vale a maior.
    const niveis = useMemo(() => {
        const contexto = montarContextoDeCombate(minhaFicha);
        return Object.fromEntries(IDS_DE_TESTE.map(id => [id, nivelDeProficiencia(minhaFicha, id, contexto)]));
    }, [minhaFicha]);
    const getProfLevel = useCallback((id) => niveis[id] || 0, [niveis]);

    const executarRolagem = useCallback((skillId, nomeTeste, tipoAttr, isSavingThrow = false) => {
        const qD = parseInt(dadosConfig) || 1;
        const fD = parseInt(facesConfig) || 20;
        const bonusFixo = parseInt(bonusConfig) || 0;

        // Medicina com o modificador de Percepção: troca atributo e proficiência; as vantagens seguem sendo as do teste pedido.
        const emprestado = usarModDe && usarModDe !== skillId ? testePorId(usarModDe) : null;
        const attrDoMod = emprestado ? emprestado.attr : tipoAttr;
        const acaoReal = acaoGasta ? resolverTipoAGastar(minhaFicha, acaoGasta) : '';
        if (acaoReal && getAcoesExibicao(minhaFicha)[acaoReal].atual + (acaoReal === 'padrao' ? getCreditoAcaoSegurada(minhaFicha) : 0) <= 0) { useStore.getState?.()?.adicionarAviso?.(`Sem ${ROTULO_ACAO[acaoGasta]} neste turno para fazer o teste.`, 'info'); return; }
        const modBase = getModificadorDoisDigitos(attrDoMod);

        const profNivel = getProfLevel(emprestado ? emprestado.id : skillId);
        const valorProficiencia = profNivel * profGlobal;

        // 🩸 Estados negativos (Exausto, Imobilizado, Vulnerável, Lento, Cego/Surdo...) dão desvantagem em testes (core/condicoes.js).
        const estados = modificadoresDeEstados(minhaFicha);
        const desvEstado = estados.desvTestes + ((estados.desvPorAtributo && estados.desvPorAtributo[tipoAttr]) || 0);
        // 🎲 Efeitos VANTAGEM/DESVANTAGEM e PISO_D20 com escopo de teste (core/efeitosCondicionais.js): 'teste' vale em todo teste e
        // 'teste:<perícia ou atributo>' só naquele. Vantagem/desvantagem sem escopo valem só em ataque; o piso sem escopo vale em todo teste.
        const contextoTeste = montarContextoDeCombate(minhaFicha);
        const rolagemTeste = { tipo: 'teste', ids: [skillId, tipoAttr] };
        const somaEfeitos = (atributo, escopoPadrao) => Math.max(0, Math.floor(valoresDeEfeitos(minhaFicha, atributo, { contexto: contextoTeste, rolagem: rolagemTeste, escopoPadrao }).reduce((acc, v) => acc + v, 0)));
        const vantEfeito = somaEfeitos('vantagem', 'ataque');
        const desvEfeito = somaEfeitos('desvantagem', 'ataque');
        const pisoD20 = Math.max(0, ...valoresDeEfeitos(minhaFicha, 'piso_d20', { contexto: contextoTeste, rolagem: rolagemTeste, escopoPadrao: 'teste' }).map(v => Math.floor(v)));
        // 🥷 O alvo escolhido é difícil de detectar (core/deteccao.js).
        const mesa = useStore.getState?.() || {};
        const alvo = mesa.alvoSelecionado ? resolverAlvoCombate(mesa.alvoSelecionado, { personagens: mesa.personagens, meuNome: mesa.meuNome, divisorPoderMesa: mesa.divisorPoderMesa }) : null;
        const desvAlvo = alvo && alvo.nome !== meuNome ? desvantagemParaDetectar(alvo.ficha, skillId) : 0;
        // 🌀 Dentro da Expansão de um inimigo com desvantagem_resistencia_inimigos: testes de resistência com desvantagem (core/expansaoPenalidades.js).
        const desvExpansao = isSavingThrow ? desvantagemNaResistencia({ ficha: minhaFicha, nome: meuNome, personagens: mesa.personagens, cenario: mesa.cenario }) : 0;
        const desvBruta = desvEstado + desvEfeito + desvAlvo + desvExpansao;
        // 🎲 Vantagem garantida (core/vantagemGarantida.js): nenhuma desvantagem a cancela.
        const vantGarantida = somaEfeitos('vantagem_garantida', 'ataque');
        const saldo = aplicarVantagemGarantida(vantEfeito, desvBruta, vantGarantida);
        const desvTotal = saldo.desvantagens;
        const usaVantDesv = saldo.vantagens > 0 || desvTotal > 0;
        let rolagem = rolarDado(qD, fD);
        let textoDesv = '';
        let dadoMantido = null;
        if (usaVantDesv) {
            const r = rolarDadosComVantagem(qD, fD, saldo.vantagens, desvTotal);
            rolagem = { sum: r.sD, details: [r.rolagemTexto] };
            dadoMantido = r.mantidos && r.mantidos.length === 1 ? r.mantidos[0] : null;
            if (desvEstado > 0) textoDesv += ` <br/> 🩸 ${desvEstado} desvantagem(ns) por estado negativo`;
            if (vantEfeito > 0) textoDesv += ` <br/> 🎲 ${vantEfeito} vantagem(ns) por efeito`;
            if (desvAlvo > 0) textoDesv += ` <br/> 🥷 ${desvAlvo} desvantagem(ns): alvo difícil de detectar`;
            if (desvEfeito > 0) textoDesv += ` <br/> 🎲 ${desvEfeito} desvantagem(ns) por efeito`;
            if (desvExpansao > 0) textoDesv += ` <br/> 🌀 ${desvExpansao} desvantagem(ns): dentro da Expansão de um inimigo`;
            if (vantGarantida > 0) textoDesv += ` <br/> 🎲 ${vantGarantida} vantagem(ns) que não pode(m) ser negada(s)${desvBruta > 0 ? ` (as ${desvBruta} desvantagem(ns) não valem)` : ''}`;
        }
        // Piso do d20 ("7 ou menos vale 8"): só com um único d20.
        let ajustePiso = 0;
        if (pisoD20 > 0 && qD === 1 && fD === 20) {
            const dado = dadoMantido !== null ? dadoMantido : rolagem.sum;
            if (dado < pisoD20) { ajustePiso = pisoD20 - dado; textoDesv += ` <br/> 🎲 Piso do d20: ${dado} vale ${pisoD20}`; }
        }
        const total = rolagem.sum + ajustePiso + modBase + valorProficiencia + bonusFixo;

        const tipoFeed = isSavingThrow ? 'saving' : 'skill';

        let stringDados = usaVantDesv ? rolagem.details[0] : `[${rolagem.details.join(", ")}]`;
        if (qD === 1 && !usaVantDesv && ajustePiso === 0) {
            if (rolagem.sum === 20 && fD === 20) stringDados = `[<strong>20</strong>] (CRITICO!)`;
            if (rolagem.sum === 1 && fD === 20) stringDados = `[<strong style="color:#ff003c;">1</strong>] (FALHA CRITICA!)`;
        }

        let detalheProf = profNivel === 2 ? `Expertise (+${valorProficiencia})` : profNivel === 1 ? `Proficiente (+${valorProficiencia})` : `S/ Prof (+0)`;

        const detalheCalc = `Dados: ${stringDados} <br/> Mod. ${rotuloDoAtributoDeTeste(attrDoMod).toUpperCase()} (${modBase}) + ${detalheProf} + Bonus (${bonusFixo})${emprestado ? ` <br/> 🔁 Com o modificador de ${emprestado.label}` : ''}${acaoReal ? ` <br/> ⏱️ Gastou ${ROTULO_ACAO[acaoReal]}` : ''}${textoDesv}`;

        if (acaoReal) { updateFicha(f => { alternarAcao(f, acaoReal, true); }); salvarFichaSilencioso(); }
        // As duas opções valem só para esta rolagem.
        setUsarModDe('');
        setAcaoGasta('');

        enviarParaFeed({
            tipo: tipoFeed,
            nome: meuNome,
            nomeTeste: nomeTeste,
            atributoAlvo: tipoAttr,
            total: total,
            detalheCalc: detalheCalc
        });

        setAbaAtiva('aba-log');
    }, [dadosConfig, facesConfig, bonusConfig, minhaFicha, meuNome, profGlobal, getModificadorDoisDigitos, getProfLevel, rolarDado, setAbaAtiva, usarModDe, acaoGasta, updateFicha, salvarFichaSilencioso]);

    const skillsFiltradas = useMemo(() => {
        return SKILLS.filter(s => s.label.toLowerCase().includes(filtro.toLowerCase()));
    }, [filtro]);

    const value = useMemo(() => ({
        minhaFicha,
        profGlobal,
        dadosConfig,
        setDadosConfig,
        facesConfig,
        setFacesConfig,
        bonusConfig,
        setBonusConfig,
        filtro,
        setFiltro,
        usarModDe,
        setUsarModDe,
        acaoGasta,
        setAcaoGasta,
        getModificadorDoisDigitos,
        toggleProf,
        getProfLevel,
        executarRolagem,
        rolarD20Puro,
        skillsFiltradas,
        updateFicha
    }), [
        minhaFicha,
        profGlobal,
        dadosConfig,
        facesConfig,
        bonusConfig,
        filtro,
        usarModDe,
        acaoGasta,
        getModificadorDoisDigitos,
        toggleProf,
        getProfLevel,
        executarRolagem,
        rolarD20Puro,
        skillsFiltradas,
        updateFicha
    ]);

    return (
        <TestesFormContext.Provider value={value}>
            {children}
        </TestesFormContext.Provider>
    );
}
