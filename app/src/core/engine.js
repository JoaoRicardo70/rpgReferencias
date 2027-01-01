// ==========================================
// ENGINE RPG — Cálculos de combate (dano, acerto, defesa)
// ==========================================
import { contarDigitos, reduzirComBonus, BASE_CA } from './utils.js';
import { escaparHtml } from './escaparHtml.js';
import { getMaximo, getBuffs, getRawBase, getPoderesDefesa, getEfeitosDeClasse } from './attributes.js';
import { getVitalMxDisplay } from './vitals.js';
import { aplicarVantagemGarantida } from './vantagemGarantida.js';
import { reducaoCustoDoGolpe } from './reducaoCustoEscopo.js';
import { ENERGIAS_COMO_PODER, getMargemCusto, limitarPercComoPoder, podeConjurarComoPoder, custoBrutoDeEnergia, somarCustosBrutos } from './custoPoder.js';
import { getVantagensDeClasse, getBonusAcertoDeClasse } from './classesMecanicas.js';
import { efeitosAtivosDoItem, efeitosDaConfigAtiva } from './efeitosItem.js';
import { calcularFatorMultiplicadorForca } from './poder.js';
import { fatorCustoDosEstados, modificadoresDeEstados } from './condicoes.js';
import { menorFatorCuraReduzida } from './suporte.js';
import { motivoDeNaoPerceber, motivoDaVantagemDeSurpresa } from './sentirPresenca.js';
import { bracoMortoContra } from './nervos.js';
import { instintoContraGolpe } from './instintoSuperior.js';
import { somarEfeitosBase, valoresDeEfeitos, montarContextoDeCombate, condicoesDoGolpe, desvantagemImpostaAoAtacante, temAcertoAutomatico, multiplicadoresCriticoExtra, dadosBonusDeDano } from './efeitosCondicionais.js';
import { fatoresDaFonte, dadosExtraDaFonte } from './danoDados.js';
import { armaVirtualDaArmaEspiritual } from './armaEspiritualDano.js';
import { resolverProficienciaPorEnergia, rotuloEnergiaProficiencia } from './proficienciaEnergia.js';
import { resolverEfeitosEntidade } from './efeitos-resolver.js';
import { percentualDeCura, fatorDaCuraPercentual } from './curaPercentual.js';
import { itemAnulado } from './anulacao.js';
import { ajudasContra } from './ajudar.js';
import { motivoEnergiaBloqueada } from './bloqueioDepois.js';
import { LIMITE_DADOS_ROLAGEM, LIMITE_VANTAGENS_LIQUIDAS } from './limiteDados.js';
import { bonusLiteralDaAdaptacao } from './adaptacaoInfinita.js';

// Status são gravados 1000x maiores que o número exibido na Ficha (core: Marcados.jsx > FATOR_EXIBICAO_STATUS).
const FATOR_EXIBICAO_STATUS = 1000;

// ==========================================
// 👻 O RESET FANTASMA DA ASCENSÃO 👻
// Valor de luta do atributo com a Ascensão oculta somada. NÃO entra mais em CA/Evasiva/Resistência nem no Acerto:
// o nível de poder pesa só pela diferença de Poder Calculado (core/disputaPoder.js).
// ==========================================
export function getPoderDeLutaStatus(ficha, statKey, isRaw = false) {
    let val = isRaw ? getRawBase(ficha, statKey) : getMaximo(ficha, statKey);
    
    const ascBase = parseInt(ficha?.ascensaoBase) || 1;
    const multA = parseFloat(ficha?.multiplicadorForcaAscensao) || 1;
    const ascEfetiva = ascBase * multA;
    
    let bonusAscensao = 0;
    const keyLower = String(statKey).toLowerCase().trim();
    
    if (['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaesp', 'carisma', 'stamina', 'constituicao'].includes(keyLower)) {
        bonusAscensao = ascEfetiva * 100000; // +100k por Ascensão
    } else if (['mana', 'aura', 'chakra', 'corpo'].includes(keyLower)) {
        bonusAscensao = ascEfetiva * 1000000000; // +1 Bilhão por Ascensão
    } else if (['vida', 'pv', 'pm'].includes(keyLower)) {
        bonusAscensao = ascEfetiva * 100000000; // +100 Milhões por Ascensão
    }
    
    return val + bonusAscensao;
}

// Base fixa da CA (core/utils.js > BASE_CA), SOMADA DEPOIS da redução, como a Proficiência no Acerto.
export { BASE_CA };

// `bonusExtra`: bônus avulso (ex.: o "Bônus Extra" digitado na tela de Defesa) que entra DENTRO da redução, como qualquer bônus fixo.
export function calcularCA(ficha, tipo, bonusExtra = 0) {
    if (!ficha) return BASE_CA;
    // CA = BASE_CA + REDUÇÃO(atributo × (1 + 3 × bônus de CA)) (+ Diferença de Poder, somada a quem ataca em core/disputaPoder.js).
    // Atributo SEM a Ascensão; a redução (core/utils.js > reduzirComBonus) pesa o bônus em proporção ao atributo, e o nível de poder pesa
    // pela diferença de Poder Calculado, não por um atributo ou bônus gigante. Condições (Cego etc.) multiplicam a CA inteira.
    let atributo = 0;
    if (tipo === 'evasiva') atributo = getRawBase(ficha, 'destreza');
    if (tipo === 'resistencia') atributo = getRawBase(ficha, 'forca');

    // ♾️ Adaptação Infinita: +8 por turno atingido, LITERAL (fora da redução, como a base da CA).
    const literal = tipo === 'resistencia' ? bonusLiteralDaAdaptacao(ficha, 'resistencia') : 0;
    const total = BASE_CA + reduzirComBonus(atributo, somarBonusBase(ficha, tipo, montarContextoDeCombate(ficha)) + (Number(bonusExtra) || 0)) + literal;
    return processarDefesaComCondicoes(ficha, tipo, total);
}

// Soma dos efeitos com propriedade BASE de um atributo de combate ('evasiva', 'resistencia', 'acerto', 'iniciativa'...) vindos de TODAS as
// fontes (core/efeitosCondicionais.js > coletarEfeitos). É o "bônus de outras fontes" que entra na redução de CA e Acerto. Efeitos com
// condição ("quando") só valem quando o contexto de combate (montarContextoDeCombate) a cumpre; sem contexto, só os sem condição.
export function somarBonusBase(ficha, atributo, contexto = {}) {
    return somarEfeitosBase(ficha, atributo, contexto);
}

// Quantidade em [0, LIMITE_DADOS_ROLAGEM] e faces em [1, LIMITE_DADOS_ROLAGEM], inteiros finitos; a vantagem líquida (vantagens - desvantagens) fica em
// [-LIMITE_VANTAGENS_LIQUIDAS, +LIMITE_VANTAGENS_LIQUIDAS]. NaN, negativo e Infinity caem no mínimo/teto em vez de travar a rolagem.
function limitarEntradaDeRolagem(v, minimo, maximo) {
    const n = Math.trunc(Number(v));
    if (Number.isNaN(n)) return Math.max(minimo, 0);
    return Math.min(maximo, Math.max(minimo, n));
}

export function rolarDadosComVantagem(qD, fD, vantagens = 0, desvantagens = 0) {
    qD = limitarEntradaDeRolagem(qD, 0, LIMITE_DADOS_ROLAGEM);
    fD = limitarEntradaDeRolagem(fD, 1, LIMITE_DADOS_ROLAGEM);
    const liquida = limitarEntradaDeRolagem(vantagens, -1e9, 1e9) - limitarEntradaDeRolagem(desvantagens, -1e9, 1e9);
    let netVantagem = Math.min(LIMITE_VANTAGENS_LIQUIDAS, Math.max(-LIMITE_VANTAGENS_LIQUIDAS, liquida));
    let totalDice = qD + Math.abs(netVantagem);
    let rolls = [];
    
    for (let i = 0; i < totalDice; i++) {
        rolls.push(Math.floor(Math.random() * fD) + 1);
    }

    let sorted = [...rolls].sort((a, b) => b - a);
    let kept = [];

    if (netVantagem > 0) {
        kept = sorted.slice(0, qD); 
    } else if (netVantagem < 0) {
        kept = sorted.slice(totalDice - qD);
    } else {
        kept = sorted; 
    }

    let sD = 0;
    let finalTexts = [];
    const pool = new Map();
    for (const k of kept) pool.set(k, (pool.get(k) || 0) + 1);

    for (let i = 0; i < rolls.length; i++) {
        let r = rolls[i];
        const restantes = pool.get(r) || 0;
        if (restantes > 0) {
            pool.set(r, restantes - 1);
            sD += r;
            finalTexts.push(`<strong>${r}</strong>`);
        } else {
            finalTexts.push(`<strike style="color:#ff003c; opacity:0.7">${r}</strike>`);
        }
    }

    let prefix = netVantagem > 0 ? `<span style="color:#0f0">[VANTAGEM]</span> ` : 
                 netVantagem < 0 ? `<span style="color:#f00">[DESVANTAGEM]</span> ` : ``;
                 
    let rolagemTexto = totalDice <= 30
        ? `${prefix}[${finalTexts.join(', ')}] = 🎲(${sD})`
        : `${prefix}[${finalTexts.slice(0, 30).join(', ')}... e mais ${(totalDice - 30).toLocaleString('pt-BR')} dados] = 🎲(${sD})`;

    return { sD, rolagemTexto, mantidos: kept };
}


function rolarDadosSimples(qtd, faces) {
    let soma = 0;
    let rolls = [];
    for (let i = 0; i < qtd; i++) {
        let r = Math.floor(Math.random() * faces) + 1;
        soma += r;
        rolls.push(r);
    }
    return { soma, rolls };
}

function formatarRolagem(qtd, faces, rolls, soma) {
    if (rolls.length <= 30) {
        return `${qtd}d${faces}: [${rolls.join(', ')}] = ${soma}`;
    }
    return `${qtd}d${faces}: [${rolls.slice(0, 30).join(', ')}... +${(rolls.length - 30).toLocaleString('pt-BR')} dados] = ${soma}`;
}

// ⚖️ Fórmula base do Dano: (soma dos dados das técnicas e/ou armas envolvidas) + (Status relacionados a elas).
// Nada de dado × status. O Custo (energia gasta) não entra aqui: ele aumenta o Poder Calculado só no momento
// do Dano (core/custoPoder.js), e quem ajusta o dano contra o alvo é a Disputa de Poder (core/disputaPoder.js).
// Cada fonte (arma, habilidade vinculada, habilidade livre, técnica) rola os próprios dados; os Status de todas elas
// entram uma vez cada (se duas fontes usam Força, a Força soma uma vez só).
// Uma fonte pode ainda trazer `dadosExtra` (outros tipos de dado rolados junto, ex.: 100d4 + 25d10) e `statusFatores`
// ({ destreza: 3 } = soma 3 x o valor exibido da Destreza, SÓ no dano; ver core/danoDados.js).
function rolarFonteDeDano({ nome, tipo, qtdDados, facesDados, sels, dadosExtra, statusFatores }) {
    const principal = rolarDadosSimples(qtdDados, facesDados);
    let soma = principal.soma;
    const partes = qtdDados > 0 ? [formatarRolagem(qtdDados, facesDados, principal.rolls, principal.soma)] : [];
    const extras = dadosExtraDaFonte({ dadosExtra });
    extras.forEach((d) => {
        const r = rolarDadosSimples(d.qtd, d.faces);
        soma += r.soma;
        partes.push(formatarRolagem(d.qtd, d.faces, r.rolls, r.soma));
    });
    const rolagem = extras.length > 0 ? `${partes.join(' + ')} = ${soma}` : (partes[0] || '');
    const fatores = fatoresDaFonte({ statusFatores });
    // Sem status escolhidos, o padrão é Força 1x; mas se a fonte traz fatores (ex.: 3*dex), a Força implícita não entra.
    const padrao = Object.keys(fatores).length > 0 ? [] : ['forca'];
    return { nome, tipo, soma, rolagem, sels: Array.isArray(sels) ? sels : padrao, fatores };
}

// Valor do Status como a Ficha Definitiva exibe (coluna Atual), usado no dano.
function valorStatusExibido(minhaFicha, k) {
    const bruto = Number(getMaximo(minhaFicha, k)) || 0;
    return Math.floor((bruto * calcularFatorMultiplicadorForca(minhaFicha, 'status')) / FATOR_EXIBICAO_STATUS);
}

// Soma os Status distintos das fontes (cada um conta uma vez). Um atributo com FATOR numa fonte (statusFatores) soma N x o valor exibido
// NO LUGAR do 1x (nunca 1x + Nx); se duas fontes dão fatores diferentes para o mesmo atributo, vale o maior (não duplica).
function somarStatusDasFontes(fontes, minhaFicha) {
    const vistos = new Set();
    const marcados = [];
    const fatores = {};
    fontes.forEach((f) => {
        f.sels.forEach((k) => { if (!vistos.has(k)) { vistos.add(k); marcados.push(k); } });
        Object.keys(f.fatores || {}).forEach((k) => { fatores[k] = Math.max(fatores[k] || 0, f.fatores[k]); });
    });
    const ordem = [...marcados, ...Object.keys(fatores).filter(k => !vistos.has(k))];
    let soma = 0;
    const detalhes = [];
    ordem.forEach((k) => {
        // O Status do dano é o MESMO número que a Ficha Definitiva mostra na coluna Atual (ex.: 240): o valor bruto vem em escala
        // 1000x maior e passa pelo fator de Ascensão/Prestígio (core/poder.js > calcularFatorMultiplicadorForca), igual à exibição.
        const base = valorStatusExibido(minhaFicha, k);
        const fator = fatores[k] !== undefined ? fatores[k] : 1;
        let val = fator === 1 ? base : Math.floor(base * fator);
        if (!Number.isFinite(val)) val = Number.MAX_SAFE_INTEGER; // valores absurdos não viram NaN no cálculo de dígitos
        soma += val;
        const nomeAttr = (minhaFicha[k] && minhaFicha[k].nome) || String(k).toUpperCase();
        detalhes.push(fator === 1
            ? `<span style="color:#ff003c">${escaparHtml(nomeAttr)}(${val.toLocaleString('pt-BR')})</span>`
            : `<span style="color:#ff003c">${escaparHtml(nomeAttr)}(${base.toLocaleString('pt-BR')} x${fator} = ${val.toLocaleString('pt-BR')})</span>`);
    });
    return { soma, detalhes };
}

// `alvo` (opcional): ficha atingida; é com ele que as condições de alvo dos efeitos `dano_dados` (alvo com estado/debuff/vida abaixo) são checadas.
// `vantagemLiquida` (opcional): vantagens menos desvantagens do Acerto deste golpe, para as condições "ataque com vantagem" e "Sneak Attack".
export function calcularDano({ minhaFicha, configArma, configHabilidades, itensEquipados, isCriticoNormal, isCriticoFatal, alvo = null, vantagemLiquida = 0 }) {
    let iDanoBruto = 0, iLetalidade = 0;
    let elementosAtaque = [];
    let nomesArmas = [];
    
    let classeHeroica = (minhaFicha.bio && minhaFicha.bio.classe) ? String(minhaFicha.bio.classe).toLowerCase() : '';
    let modCriticoBaseNormal = 2;
    let modCriticoBaseFatal = 4;
    
    if (classeHeroica === 'archer') iLetalidade += 20; 
    if (classeHeroica === 'assassin') {
        modCriticoBaseNormal = 3; 
        modCriticoBaseFatal = 5;
    }

    itensEquipados.forEach(item => {
        let v = parseFloat(item.bonusValor) || 0;
        if (item.bonusTipo === 'dano_bruto') iDanoBruto += v;
        if (item.bonusTipo === 'letalidade') iLetalidade += Math.floor(v);
        if (item.tipo === 'arma' || item.tipo === 'artefato') {
            if (item.elemento && item.elemento !== 'Neutro') elementosAtaque.push(formatElemSpan(item.elemento));
            nomesArmas.push(escaparHtml(item.nome));
        }
    });

    let nomesMagias = [];
    // 🚫 Técnica anulada (core/anulacao.js) não entra no golpe até o próximo turno do portador.
    let magiasEquipadas = minhaFicha.ataquesElementais ? minhaFicha.ataquesElementais.filter(e => e && e.equipado && !itemAnulado(minhaFicha, 'ataquesElementais', e.id)) : [];
    magiasEquipadas.forEach(atk => {
        let v = parseFloat(atk.bonusValor) || 0;
        if (atk.bonusTipo === 'dano_bruto' && v > 0) iDanoBruto += v;
        if (atk.bonusTipo === 'letalidade' && v > 0) iLetalidade += Math.floor(v);
        if (atk.elemento && atk.elemento !== 'Neutro') elementosAtaque.push(formatElemSpan(atk.elemento));
        nomesMagias.push(escaparHtml(atk.nome));
    });

    // ⚖️ Multiplicadores de Dano EXTINTOS do dano (pedido do usuário — inflavam demais os números):
    // MBase/MGeral/MFormas/MAbs/MPotencial/MÚnico da aba Dano, os efeitos de DANO/GERAL, a Fúria
    // Berserker e o "Mult Dano" de itens/magias agora só multiplicam o Poder Calculado
    // (core/poder.js > getGlobalMultipliers). O dano contra cada alvo é ajustado depois pela
    // Disputa de Poder (core/disputaPoder.js). Só o Crítico continua multiplicando aqui.

    let drenosPorEnergia = {};
    let drenos = [];
    let custoTxt = [];
    let innateNames = []; 

    // `golpe` (opcional): a técnica que paga; a Redução de Custo com escopo do elemento dela também vale (core/reducaoCustoEscopo.js).
    function calcularDreno(energiaKey, custoPerc, golpe = null) {
        if (custoPerc <= 0) return { dreno: 0, combustao: 0 };
        let eng = minhaFicha[energiaKey];
        if (!eng) return { dreno: 0, combustao: 0 };
        let bEnergia = getBuffs(minhaFicha, energiaKey);
        // 🔥 CORREÇÃO (mesma causa-raiz das rodadas já resolvidas em PoderesFormContext.jsx >
        // dispararAtaque e AtaqueFormContext.jsx > cálculo manual, ver core/vitals.js >
        // getVitalMxDisplay): "atual" é SEMPRE guardado na escala EXIBIDA/comprimida
        // (calcVitalScale), nunca no valor bruto de getMaximo — usar getMaximo aqui pra tirar o %
        // e depois subtrair o resultado de "atual" causava um dreno gigantesco e desproporcional
        // sempre que o Máximo bruto do personagem já tivesse cruzado uma fronteira de compressão.
        let mx = getVitalMxDisplay(energiaKey, minhaFicha);
        let combustao = Math.floor(mx * (custoPerc / 100));
        let redBase = eng.reducaoCusto ? parseFloat(eng.reducaoCusto) : 0;
        let red = Math.min(100, redBase + bEnergia.reducaoCusto + reducaoCustoDoGolpe(bEnergia, golpe));
        // 💸 Condição que encarece a energia (core/condicoes.js > fatorCustoDosEstados): só o que é drenado; o Poder do golpe não muda.
        let dreno = Math.floor(combustao * (1 - (red / 100)) * fatorCustoDosEstados(minhaFicha, energiaKey));
        return { dreno, combustao };
    }

    let armaEquipada = itensEquipados.find(i => i.tipo === 'arma');
    // ⚔️ Arma Espiritual EQUIPADA: fonte de dano à parte (core/armaEspiritualDano.js); desequipada ou sem acesso = null.
    const armaEsp = armaVirtualDaArmaEspiritual(minhaFicha);
    if (armaEsp) nomesArmas.push(escaparHtml(armaEsp.nome));

    // 🔋 Custos que viram Poder no golpe (core/custoPoder.js): [{ energia, bruto }].
    let custosPoder = [];
    // `perc` em semDesgaste conta como gasto de energia para o Zenkai POR DESIGN (potencial gasto), limitado pelo teto por turno.
    // `semDesgaste` (sem Redução de Custo = "como Poder"/Ressonância Natural): a energia NÃO foi descontada; o Zenkai (core/zenkaiMedicao.js) conta esse "potencial gasto" por `perc`.
    const registrarCustoPoder = (energia, perc, aplicarReducao, golpe = null) => {
        const bruto = custoBrutoDeEnergia(minhaFicha, energia, perc, aplicarReducao, golpe);
        if (bruto > 0) custosPoder.push({ energia, bruto, perc: parseFloat(perc) || 0, ...(aplicarReducao ? {} : { semDesgaste: true }) });
    };
    let comoPoderNames = [];
    // O custo sem o que a condição de QUEM GOLPEIA encareceu: o Reflexo "igual" cobra o golpe, e a condição de quem reflete entra lá.
    const semCondicao = (valor, energiaKey) => { const f = fatorCustoDosEstados(minhaFicha, energiaKey); return f === 1 ? valor : Math.round(valor / f); };
    // ↩️ Custo CHEIO do golpe (para o Reflexo que cobra o mesmo valor): o que foi gasto + o que "como Poder" teria gasto sem ser Poder.
    let custoCheioExtra = 0;

    if (armaEquipada && configArma && configArma.percEnergia > 0) {
        let { dreno } = calcularDreno(configArma.energiaCombustao, configArma.percEnergia);
        registrarCustoPoder(configArma.energiaCombustao, configArma.percEnergia, true);
        if (dreno > 0) {
            if (!drenosPorEnergia[configArma.energiaCombustao]) drenosPorEnergia[configArma.energiaCombustao] = 0;
            drenosPorEnergia[configArma.energiaCombustao] += dreno;
        }
    }

    for (let i = 0; i < configHabilidades.length; i++) {
        let hab = configHabilidades[i];
        let isElemental = (hab.vertente || '').toLowerCase().includes('elemental');
        let margem = getMargemCusto(hab);
        let comoPoder = !!hab.comoPoder && podeConjurarComoPoder(minhaFicha, hab) && margem.max > 0;

        if (comoPoder) {
            // 0% de energia gasta, benefício do Custo escolhido na margem, com Mana, Aura e Chakra juntas.
            let perc = limitarPercComoPoder(hab, hab.percComoPoder);
            ENERGIAS_COMO_PODER.forEach(e => registrarCustoPoder(e, perc, false));
            comoPoderNames.push(escaparHtml(`${hab.nome} ${perc}%`));
            // O Reflexo "igual" cobra o que o golpe custaria: com o desconto do Domínio da Técnica, como no caminho normal.
            let fatorDomCheio = Number.isFinite(hab.fatorCustoDominio) ? Math.min(1, Math.max(0, hab.fatorCustoDominio)) : 1;
            if (hab.custoPercentual > 0 && !isElemental) custoCheioExtra += semCondicao(calcularDreno(hab.energiaCombustao, hab.custoPercentual * fatorDomCheio, hab).dreno, hab.energiaCombustao);
        } else if (hab.custoPercentual > 0) {
            if (isElemental) {
                // Ressonância Natural (Elemental inato): sem custo, e as três energias entram no Poder do golpe.
                ENERGIAS_COMO_PODER.forEach(e => registrarCustoPoder(e, hab.custoPercentual, false));
                innateNames.push(escaparHtml(hab.nome));
            } else {
                // 🎚️ Técnica do Grimório: o Domínio do elemento barateia o que é DRENADO (core/dominios.js > fatorCustoDominio);
                // o Poder do golpe continua contando o Custo cheio.
                let fatorDom = Number.isFinite(hab.fatorCustoDominio) ? Math.min(1, Math.max(0, hab.fatorCustoDominio)) : 1;
                let { dreno } = calcularDreno(hab.energiaCombustao, hab.custoPercentual * fatorDom, hab);
                registrarCustoPoder(hab.energiaCombustao, hab.custoPercentual, true, hab);
                if (dreno > 0) {
                    if (!drenosPorEnergia[hab.energiaCombustao]) drenosPorEnergia[hab.energiaCombustao] = 0;
                    drenosPorEnergia[hab.energiaCombustao] += dreno;
                }
            }
        }
    }

    // 🔋 Energia paga acima do Custo mínimo (margem escolhida no golpe, core/configGolpe.js > custoDoGolpe): sempre sai da energia, mesmo no Inato.
    configHabilidades.forEach((hab) => {
        if (!(hab.custoExtra > 0)) return;
        const { dreno } = calcularDreno(hab.energiaCombustao, hab.custoExtra, hab);
        registrarCustoPoder(hab.energiaCombustao, hab.custoExtra, true, hab);
        if (dreno > 0) drenosPorEnergia[hab.energiaCombustao] = (drenosPorEnergia[hab.energiaCombustao] || 0) + dreno;
    });

    for (let key in drenosPorEnergia) {
        let eng = minhaFicha[key];
        let totalDreno = drenosPorEnergia[key];
        // ⛔ Energia bloqueada depois de uma Habilidade (core/bloqueioDepois.js).
        const bloqueio = totalDreno > 0 ? motivoEnergiaBloqueada(minhaFicha, key) : '';
        if (bloqueio) return { erro: bloqueio };
        if (totalDreno > 0 && (eng?.atual ?? 0) < totalDreno) {
            return { erro: `Sem ${key.toUpperCase()} suficiente! Custo Total: ${totalDreno.toLocaleString('pt-BR')}` };
        }
        if (totalDreno > 0) {
            drenos.push({ key, valor: totalDreno });
            custoTxt.push(`${totalDreno.toLocaleString('pt-BR')} ${escaparHtml(key.toUpperCase())}`);
        }
    }

    if (innateNames.length > 0) {
        custoTxt.push(`<span style="color:#0f0; text-shadow: 0 0 5px #0f0;">ZERO (${innateNames.join(', ')} Inato)</span>`);
    }
    if (comoPoderNames.length > 0) {
        custoTxt.push(`<span style="color:#0f0; text-shadow: 0 0 5px #0f0;">ZERO (${comoPoderNames.join(', ')} como Poder)</span>`);
    }

    // 🎲 Fontes de dano: a arma equipada com dados, as habilidades vinculadas a ela e as livres/técnicas com dados.
    const fontes = [];
    if (armaEquipada && (armaEquipada.dadosQtd || 0) > 0) {
        fontes.push(rolarFonteDeDano({ nome: armaEquipada.nome, tipo: 'arma', qtdDados: armaEquipada.dadosQtd, facesDados: armaEquipada.dadosFaces || 20, sels: configArma ? configArma.statusUsados : null }));
    }
    if (armaEsp && armaEsp.dadosQtd > 0) {
        // Atributos sem "multiplica" somam (como os Status da arma); com "multiplica" multiplicam os dados da EA.
        const fonteEA = rolarFonteDeDano({ nome: armaEsp.nome, tipo: 'arma', qtdDados: armaEsp.dadosQtd, facesDados: armaEsp.dadosFaces, sels: armaEsp.danoAtributos.filter(a => !a.multiplica).map(a => a.atributo) });
        const multiplicadores = armaEsp.danoAtributos.filter(a => a.multiplica);
        if (multiplicadores.length > 0) {
            const partes = [];
            let fator = 1;
            multiplicadores.forEach(a => {
                const v = valorStatusExibido(minhaFicha, a.atributo) * (a.fator || 1);
                fator *= v;
                partes.push(`${(minhaFicha[a.atributo] && minhaFicha[a.atributo].nome) || a.atributo.toUpperCase()} x${v.toLocaleString('pt-BR')}`);
            });
            fonteEA.soma = Math.floor(fonteEA.soma * fator);
            if (!Number.isFinite(fonteEA.soma)) fonteEA.soma = Number.MAX_SAFE_INTEGER; // valores absurdos não viram NaN no cálculo de dígitos
            fonteEA.rolagem += ` (${partes.join(' · ')}) = ${fonteEA.soma.toLocaleString('pt-BR')}`;
        }
        fontes.push(fonteEA);
    }
    for (let i = 0; i < configHabilidades.length; i++) {
        const hab = configHabilidades[i];
        if ((hab.dadosQtd || 0) <= 0 && dadosExtraDaFonte(hab).length === 0 && Object.keys(fatoresDaFonte(hab)).length === 0) continue;
        const vinculada = !!armaEquipada && !!hab.armaVinculada && String(hab.armaVinculada) === String(armaEquipada.id);
        fontes.push(rolarFonteDeDano({ nome: hab.nome, tipo: vinculada ? 'vinculada' : 'habilidade', qtdDados: hab.dadosQtd || 0, facesDados: hab.dadosFaces || 20, sels: hab.statusUsados, dadosExtra: hab.dadosExtra, statusFatores: hab.statusFatores }));
    }
    // 🎲 Efeitos `dano_dados` (Poder, Passiva, Item, Combo, Suporte, buff de gatilho...): dados somados ao dano ROLADO. Só há bônus se existe um golpe
    // (alguma fonte com dados); respeitam o "quando" e o limite total de dados (core/danoDados.js). Entram na soma ANTES do crítico, então o multiplicador
    // do crítico os multiplica como multiplica os dados da arma/habilidade. Multiplicadores de Poder não os tocam. Não têm Status (sels vazio).
    if (fontes.length > 0) {
        dadosBonusDeDano(minhaFicha, montarContextoDeCombate(minhaFicha, alvo, '', { vantagemLiquida })).forEach((b) => {
            fontes.push(rolarFonteDeDano({ nome: b.nome || 'Bônus de dado', tipo: 'bonus', qtdDados: b.qtd, facesDados: b.faces, sels: [] }));
        });
    }

    const somaDados = fontes.reduce((s, f) => s + f.soma, 0);
    const status = somarStatusDasFontes(fontes, minhaFicha);
    let somaDanos = fontes.length > 0 ? somaDados + status.soma : 0;
    somaDanos += iDanoBruto;

    if (fontes.length === 0 && somaDanos === 0) {
        return { erro: 'Nenhuma fonte de dano! Equipe uma arma com dados ou ative habilidades com dados de dano.' };
    }

    // 💥 MULT_CRITICO / MULT_CRITICO_FATAL somam ao multiplicador base (x2 / x4; Assassin x3 / x5).
    const extraCritico = multiplicadoresCriticoExtra(minhaFicha, alvo, { vantagemLiquida });
    let multCritico = 1;
    let nomeCritico = '';
    if (isCriticoFatal) {
        multCritico = modCriticoBaseFatal + extraCritico.fatal;
        nomeCritico = 'CRÍTICO FATAL';
    } else if (isCriticoNormal) {
        multCritico = modCriticoBaseNormal + extraCritico.normal;
        nomeCritico = 'CRÍTICO NORMAL';
    }

    let multEfetivo = multCritico;
    
    let total = Math.floor(somaDanos * multEfetivo);
    if (isNaN(total)) total = 0;

    let digitosGerais = contarDigitos(total);
    const letalidadeCalculada = Math.max(0, digitosGerais - 8) + Math.floor(iLetalidade);
    const letalidadePorTamanho = Math.max(0, digitosGerais - 8);

    let danoReduzido = total;
    if (letalidadePorTamanho > 0) {
        danoReduzido = Math.floor(total / Math.pow(10, letalidadePorTamanho));
    } else {
        danoReduzido = Math.floor(total);
    }

    let txtEng = '';
    if (custoTxt.length > 0) {
        let uniqueCustos = [...new Set(custoTxt)];
        txtEng = `<br>Custo de Combustão: <strong style="color:#f0f;">${uniqueCustos.join(' e ')}</strong>`;
    }

    let multArr = [];
    if (multCritico > 1) multArr.push(`<span style="color:#ffcc00">x${Math.round(multCritico * 100) / 100}(${nomeCritico})</span>`); 
    let multStr = multArr.length > 0 ? multArr.join(' * ') : 'Nenhum (x1, os multiplicadores agora valem no Poder Calculado)';

    let detalheLinhas = [`<span style="color:#ffcc00; font-weight:bold;">[MÁQUINA DE CÁLCULO]</span>`];

    fontes.forEach(f => {
        const cor = f.tipo === 'arma' ? '#0f0' : '#f0f';
        const rotulo = f.tipo === 'arma' ? 'Dados da Arma' : (f.tipo === 'vinculada' ? 'Dados da Habilidade (vinculada à arma)' : (f.tipo === 'bonus' ? 'Dados de Bônus' : 'Dados da Habilidade'));
        detalheLinhas.push(`<strong style="color:${cor}">${rotulo} [${escaparHtml(f.nome)}]:</strong> <span style="color:${cor}">${f.rolagem}</span>`);
    });
    if (fontes.length > 0) {
        detalheLinhas.push(`<strong>Soma dos Dados:</strong> ${somaDados.toLocaleString('pt-BR')}`);
        detalheLinhas.push(`<strong>Status:</strong> ${status.detalhes.join(' + ')} = <strong style="color:#ff003c">${status.soma.toLocaleString('pt-BR')}</strong>`);
        detalheLinhas.push(`<strong>Dano Base:</strong> ${somaDados.toLocaleString('pt-BR')} (dados) + ${status.soma.toLocaleString('pt-BR')} (status) = ${(somaDados + status.soma).toLocaleString('pt-BR')}`);
    }

    detalheLinhas.push(`<strong>Soma:</strong> ${somaDanos.toLocaleString('pt-BR')}${iDanoBruto > 0 ? ` (inclui +${iDanoBruto.toLocaleString('pt-BR')} bruto)` : ''}`);
    detalheLinhas.push(`<strong>Multiplicadores:</strong> ${multStr} = <strong style="color:#fff;">x${multEfetivo % 1 === 0 ? multEfetivo : multEfetivo.toFixed(2)}</strong>`);
    detalheLinhas.push(`<strong>Dano Total:</strong> ${somaDanos.toLocaleString('pt-BR')} x ${multEfetivo % 1 === 0 ? multEfetivo : multEfetivo.toFixed(2)} = <strong style="color:#ff003c; font-size:1.1em;">${total.toLocaleString('pt-BR')}</strong>`);

    const custoPoderBruto = somarCustosBrutos(custosPoder);
    if (custoPoderBruto > 0) {
        detalheLinhas.push(`<strong style="color:#0ff">Custo no Poder:</strong> o Custo não entra no dano; ele aumenta o Poder deste golpe na Disputa de Poder.`);
    }

    let detalheConta = `<div style="margin-top: 15px; padding: 10px; background: rgba(0,0,0,0.3); border-radius: 5px; border-left: 3px solid #ffcc00; font-family: monospace; font-size: 0.95em; color: #ccc;">
    ${detalheLinhas.join('<br>')}
    </div>`;

    const rolagemTextoFinal = fontes.map(f => `${f.tipo === 'arma' ? 'Arma' : escaparHtml(f.nome)}: ${f.rolagem}`).join(' | ');

    let allAttrNames = new Set();
    if (configArma) (configArma.statusUsados || []).forEach(s => allAttrNames.add((minhaFicha[s] && minhaFicha[s].nome) || s.toUpperCase()));
    configHabilidades.forEach(h => (h.statusUsados || []).forEach(s => allAttrNames.add((minhaFicha[s] && minhaFicha[s].nome) || s.toUpperCase())));
    fontes.forEach(f => Object.keys(f.fatores || {}).forEach(k => allAttrNames.add((minhaFicha[k] && minhaFicha[k].nome) || k.toUpperCase())));
    if (armaEsp) armaEsp.danoAtributos.forEach(a => allAttrNames.add((minhaFicha[a.atributo] && minhaFicha[a.atributo].nome) || a.atributo.toUpperCase()));

    let armaStr = "";
    let combinados = nomesArmas.concat(nomesMagias);
    if (combinados.length) armaStr = ` usando <strong>${combinados.join(' e ')}</strong>`;
    if (elementosAtaque.length) armaStr += ` [${elementosAtaque.join(' / ')}]`;

    if (isCriticoFatal) armaStr += ` 🔥 FATAL 🔥`;
    else if (isCriticoNormal) armaStr += ` ⚡ CRÍTICO ⚡`;

    return {
        dano: danoReduzido, 
        letalidade: letalidadeCalculada,
        rolagem: rolagemTextoFinal || 'Nenhuma rolagem',
        rolagemMagica: "",
        atributosUsados: [...allAttrNames].join(' + '),
        detalheEnergia: txtEng, armaStr,
        detalheConta, drenos, energiaDrenada: true,
        custoPoderBruto, custosPoder,
        custoCheioTotal: drenos.reduce((s, d) => s + semCondicao(Number(d.valor) || 0, d.key), 0) + custoCheioExtra
    };
}

// Trecho da conta do Acerto. O pedido de defesa o tira (services/escolhaDefesa.js): ele entregaria um golpe Indesviável que o alvo bloqueou.
export const TEXTO_ACERTO_AUTOMATICO = ' | acerto automático';

// `alvo` (opcional): ficha atingida; é com ele que as condições "alvo com estado / vida abaixo de" dos efeitos são checadas.
// `atacanteMuitoSuperior` (função, opcional): o Poder deste golpe vence o Instinto Superior do alvo? (core/forcaBruta.js)
// `usarProf` (opcional): se a Proficiência está ligada; com ela, a ficha pode trocar `prof` pela Proficiência da energia do golpe
// (core/proficienciaEnergia.js). Sem `proficienciaPorEnergia` na ficha, `prof` vale exatamente como vem. `energia` (opcional): energia do golpe.
export function calcularAcerto({ qD, fD, prof: profInformada, usarProf, energia, bonus, sels, minhaFicha, itensEquipados, vantagens = 0, desvantagens = 0, alvo = null, aplicarDesvantagemDoAlvo = true, atacanteMuitoSuperior = null, semDefesa = null }) {
    // Dados: qtd em [0, LIMITE_DADOS_ROLAGEM] (0 = sem dado, usado para totais fixos; a UI já exige >= 1) e faces em [1, LIMITE] (negativo/NaN/Infinity viram o mínimo ou o teto); mesma regra de rolarDadosComVantagem.
    qD = limitarEntradaDeRolagem(qD, 0, LIMITE_DADOS_ROLAGEM);
    fD = limitarEntradaDeRolagem(fD, 1, LIMITE_DADOS_ROLAGEM);
    // ENERGIA DO GOLPE: nenhum chamador passa `energia` porque o Acerto é rolado ANTES de escolher habilidade/arma do Dano (a energia cobrada
    // só é conhecida lá, em calcularDano). Sem `energia`, a Proficiência por energia usa a energia presumida (arma configurada ou 1º Poder
    // ativo com custo, ver energiaDoGolpe). Quem já souber a energia deve passá-la em `energia` para o Acerto e o custo coincidirem.
    const profLigada = usarProf === undefined ? (Number(profInformada) || 0) > 0 : !!usarProf;
    const profEnergia = profLigada ? resolverProficienciaPorEnergia(minhaFicha, profInformada, energia) : { valor: profInformada, energia: null };
    const prof = profEnergia.valor;
    let iAcerto = 0;
    let nomesArmas = [];
    let tiposArmas = []; 

    itensEquipados.forEach(item => {
        if (item.bonusTipo === 'bonus_acerto') iAcerto += (parseFloat(item.bonusValor) || 0);
        if (item.tipo === 'arma' || item.tipo === 'artefato') {
            nomesArmas.push(escaparHtml(item.nome));
            let itemStr = String(item.armaTipo || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            tiposArmas.push(itemStr);
        }
    });
    // ⚔️ Arma Espiritual equipada conta como arma no Acerto (nome e tipo).
    const armaEspAcerto = armaVirtualDaArmaEspiritual(minhaFicha);
    if (armaEspAcerto) {
        nomesArmas.push(escaparHtml(armaEspAcerto.nome));
        tiposArmas.push(String(armaEspAcerto.armaTipo || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
    }

    // 🛡️ Vantagem de CLASSE (Saber/Lancer/Archer com a arma do tipo, Rider montado): soma às que o jogador marcou.
    const vantagemClasse = getVantagensDeClasse(minhaFicha, tiposArmas);
    // 🩸 Estados negativos (Exaustão 3+, Cego/Surdo...) somam desvantagens a todo ataque (core/condicoes.js).
    const desvantagemEstados = modificadoresDeEstados(minhaFicha).desvAtaque;
    // 🎲 Efeitos VANTAGEM/DESVANTAGEM (escopo ataque) e PISO_D20 (só vale em ataque se o escopo disser 'ataque' ou 'tudo'), core/efeitosCondicionais.js.
    const contexto = { ...montarContextoDeCombate(minhaFicha, alvo), ...condicoesDoGolpe(minhaFicha) };
    const rolagemAtaque = { tipo: 'ataque', ids: [] };
    const somaEfeitos = (atributo, escopoPadrao) => Math.min(LIMITE_VANTAGENS_LIQUIDAS, Math.max(0, Math.floor(valoresDeEfeitos(minhaFicha, atributo, { contexto, rolagem: rolagemAtaque, escopoPadrao }).reduce((s, v) => s + v, 0))));
    const vantagemEfeitos = somaEfeitos('vantagem', 'ataque');
    // 🛡️ Alvo-personagem com o efeito DESVANTAGEM_ATACANTE impõe dados de desvantagem a quem o ataca.
    const fichaDoAlvo = alvo && typeof alvo === 'object' ? (alvo.isPersonagem && alvo.ficha ? alvo.ficha : null) : null;
    const desvantagemDoAlvo = aplicarDesvantagemDoAlvo ? desvantagemImpostaAoAtacante(fichaDoAlvo, minhaFicha, { atacadoDeSurpresa: () => !!motivoDeNaoPerceber(minhaFicha, fichaDoAlvo, { ignorarImunidade: true }) }) : 0;
    const instinto = aplicarDesvantagemDoAlvo ? instintoContraGolpe({ fichaDefensor: fichaDoAlvo, fichaAtacante: minhaFicha, atacanteMuitoSuperior }) : { desvantagens: 0, vencido: '' };
    const desvantagemEfeitos = somaEfeitos('desvantagem', 'ataque') + desvantagemDoAlvo + instinto.desvantagens;
    // 🩸 O alvo Imobilizado/Incapacitado/Cego dá Vantagem a quem o ataca (core/condicoes.js); 😲 pegá-lo de surpresa dá +1. Só em golpe de alvo único.
    const vantagemDoEstado = aplicarDesvantagemDoAlvo && fichaDoAlvo ? modificadoresDeEstados(fichaDoAlvo).vantagemContraEle : 0;
    const surpresa = aplicarDesvantagemDoAlvo && fichaDoAlvo ? motivoDaVantagemDeSurpresa(minhaFicha, fichaDoAlvo) : '';
    const pisoD20 = Math.max(0, ...valoresDeEfeitos(minhaFicha, 'piso_d20', { contexto, rolagem: rolagemAtaque, escopoPadrao: 'teste' }).map(v => Math.floor(v)));
    // 🤝 Aliados que me ajudam contra este alvo (core/ajudar.js): +1 vantagem cada. Só em golpe de alvo único.
    const ajudas = aplicarDesvantagemDoAlvo && alvo && typeof alvo === 'object' ? ajudasContra(minhaFicha, alvo.personagemNome || alvo.nome) : [];
    const totalVantagens = (parseInt(vantagens) || 0) + vantagemClasse.vantagens + vantagemEfeitos + ajudas.length + vantagemDoEstado + (surpresa ? 1 : 0);
    // 🦾 Braço Morto (core/nervos.js): vale em qualquer golpe, inclusive em área.
    const bracoMorto = bracoMortoContra(minhaFicha, alvo && typeof alvo === 'object' ? alvo.personagemNome || alvo.nome : '');
    const totalDesvantagens = (parseInt(desvantagens) || 0) + desvantagemEstados + desvantagemEfeitos + (bracoMorto ? 1 : 0);
    // 🗡️ Saldo do golpe: vai no feed do Acerto e decide "ataque com vantagem"/Sneak Attack no Acerto, no Crítico e no Dano.
    // 🎲 Vantagem garantida (core/vantagemGarantida.js): nenhuma desvantagem a cancela.
    const rolagemFinal = aplicarVantagemGarantida(totalVantagens, totalDesvantagens, somaEfeitos('vantagem_garantida', 'ataque'));
    const vantagemLiquida = rolagemFinal.vantagens - rolagemFinal.desvantagens;
    const contextoDoGolpe = montarContextoDeCombate(minhaFicha, alvo, '', { vantagemLiquida });
    let { sD, rolagemTexto, mantidos } = rolarDadosComVantagem(qD, fD, rolagemFinal.vantagens, rolagemFinal.desvantagens);
    if (rolagemFinal.desvantagens === 0 && totalDesvantagens > 0 && somaEfeitos('vantagem_garantida', 'ataque') > 0) {
        rolagemTexto = `${rolagemTexto || ''} (🎲 vantagem que não pode ser negada: ${totalDesvantagens} desvantagem(ns) ignorada(s))`.trim();
    }
    // Piso do d20 ("7 ou menos vale 8"): só com um único d20; vale ANTES de decidir o 20/1 natural (um 1 que vira 8 não é falha crítica).
    if (pisoD20 > 0 && qD === 1 && fD === 20 && mantidos && mantidos.length === 1 && mantidos[0] < pisoD20) {
        sD += pisoD20 - mantidos[0];
        mantidos = [pisoD20];
        rolagemTexto += ` (mínimo ${pisoD20})`;
    }

    // Atributos escolhidos (somados), sem a Ascensão oculta. A redução vem depois, sobre o total com os bônus.
    const atributosBrutos = sels.reduce((soma, s) => soma + getRawBase(minhaFicha, s), 0);

    // 🎲 20 natural sempre acerta e 1 natural sempre falha (um único d20; vale o dado que ficou após vantagem/desvantagem).
    const naturalD20 = (qD === 1 && fD === 20 && mantidos && mantidos.length === 1 && (mantidos[0] === 20 || mantidos[0] === 1)) ? mantidos[0] : null;
    // O d20 que ficou (2 a 19 também): é ele que decide Crítico e Crítico Fatal (core/critico.js), sem ler o texto da rolagem.
    const dadoNatural = (qD === 1 && fD === 20 && mantidos && mantidos.length === 1) ? mantidos[0] : null;

    let bp = getPoderesDefesa(minhaFicha, 'bonus_acerto');
    const bonusClasse = getBonusAcertoDeClasse(minhaFicha);
    
    let bonusProfArma = 0;
    let nomesProfArma = [];
    let efeitosClasse = getEfeitosDeClasse(minhaFicha);
    
    for (let i = 0; i < efeitosClasse.length; i++) {
        let ef = efeitosClasse[i];
        let propNormalizada = (ef.propriedade || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        
        if (propNormalizada === 'proficiencia_arma') {
            let armaAlvo = (ef.atributo || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            
            if (tiposArmas.includes(armaAlvo)) {
                bonusProfArma += (parseFloat(ef.valor) || 0);
                const nomeProf = ef.atributo.trim().toUpperCase();
                if (!nomesProfArma.includes(nomeProf)) nomesProfArma.push(nomeProf);
            }
        }
    }

    let atrNames = [];
    // Ficha antiga pode não ter o atributo: cai no nome da chave em vez de quebrar a rolagem.
    for (let i = 0; i < sels.length; i++) atrNames.push(minhaFicha[sels[i]]?.nome || sels[i].toUpperCase());

    let armaStr = nomesArmas.length ? ` equipado com <strong>${nomesArmas.join(' e ')}</strong>` : '';

    // ACERTO = REDUÇÃO(atributo × (1 + 3 × bônus de Acerto)) + dado + Proficiência (+ Diferença de Poder, somada em core/disputaPoder.js).
    // Bônus de Acerto reduzidos: Bônus Fixo, Forma, Efeitos (ACERTO + BASE), Arma e Classe. Fora da redução: Prof e Maestria de arma (Proficiências).
    // `bonusEfeitos`: efeitos ACERTO + BASE de Habilidades/Poderes/Formas, Passivas, Combos, Suporte, Itens e Pactos (somarBonusBase).
    const bonusEfeitos = somarBonusBase(minhaFicha, 'acerto', contextoDoGolpe);
    // 🎯 ACERTO_AUTOMATICO: o golpe conta como acerto contra o alvo sem olhar a defesa (core/disputaPoder.js > resolverAcertoNoAlvo). A versão "Geral" ignora
    // o alvo e vale para os outros atingidos de um golpe em área (um 'quando' sobre o alvo escolhido não vale para eles).
    const acertoAutomaticoGeral = temAcertoAutomatico(minhaFicha, null, { vantagemLiquida, semDefesa });
    const acertoAutomatico = alvo ? temAcertoAutomatico(minhaFicha, alvo, { vantagemLiquida, semDefesa }) : acertoAutomaticoGeral;
    const bonusReduzidos = bonus + bp + iAcerto + bonusClasse + bonusEfeitos;
    const atributoEBonus = reduzirComBonus(atributosBrutos, bonusReduzidos);
    // ♾️ Adaptação Infinita: +8 de Acerto por turno, LITERAL (fora da redução, como a Proficiência).
    const acertoAdaptacao = bonusLiteralDaAdaptacao(minhaFicha, 'acerto');

    const comSinal = (n) => (n >= 0 ? '+' : '') + n;
    let profBonusTexto = 'Atributo + bônus (reduzido): ' + comSinal(atributoEBonus) + (profEnergia.energia ? ` | Prof (${prof}, ${rotuloEnergiaProficiencia(profEnergia.energia)})` : ' | Prof: +' + prof) +
                         (bonus !== 0 ? ' | Bônus Fixo: ' + comSinal(bonus) : '') +
                         (bp > 0 ? ' | Forma: +' + bp : '') +
                         (bonusEfeitos !== 0 ? ' | Efeitos: ' + comSinal(bonusEfeitos) : '') +
                         (acertoAdaptacao > 0 ? ' | ♾️ Adaptação Infinita: +' + acertoAdaptacao : '') +
                         (iAcerto > 0 ? ' | Arma: +' + iAcerto : '') +
                         (bonusProfArma > 0 ? ` | Maestria (${nomesProfArma.join(', ')}): +${bonusProfArma}` : '') +
                         (bonusClasse > 0 ? ` | Classe (Rider): +${bonusClasse}` : '') +
                         (vantagemClasse.vantagens > 0 ? ` | ${vantagemClasse.motivos.join(' + ')}` : '') +
                         (ajudas.length > 0 ? ` | 🤝 Ajuda de ${ajudas.map(a => escaparHtml(a.de)).join(', ')}: +${ajudas.length} vantagem` : '') +
                         (vantagemDoEstado > 0 ? ` | Estado do alvo: +${vantagemDoEstado} vantagem` : '') +
                         (bracoMorto ? ' | 🦾 Braço Morto: +1 desvantagem' : '') +
                         (surpresa ? ' | 😲 Surpresa: +1 vantagem' : '') +
                         // O feed é público: não diz se veio do Instinto Superior nem por que ele não agiu (exporia o Poder ou um dom raro do outro lado).
                         (desvantagemDoAlvo + instinto.desvantagens > 0 ? ` | ${alvo.nome || 'Alvo'} impõe ${desvantagemDoAlvo + instinto.desvantagens} dado(s) de desvantagem` : '') +
                         (acertoAutomatico ? TEXTO_ACERTO_AUTOMATICO : '');

    return {
        acertoTotal: Math.floor(atributoEBonus + sD + prof + bonusProfArma + acertoAdaptacao),
        // 🔁 Para a Deflexão (core/deflexao.js): o bônus do acerto SEM o dado e o dado rolado, gravados no feed do golpe.
        acertoBonus: Math.floor(atributoEBonus + prof + bonusProfArma + acertoAdaptacao),
        acertoDados: { qtd: qD, faces: fD },
        ...(naturalD20 ? { naturalD20 } : {}),
        ...(dadoNatural ? { dadoNatural } : {}),
        ...(vantagemLiquida !== 0 ? { vantagemLiquida } : {}),
        ...(desvantagemDoAlvo + instinto.desvantagens > 0 ? { desvantagemDoAlvo: desvantagemDoAlvo + instinto.desvantagens } : {}),
        ...(acertoAutomatico ? { acertoAutomatico: true } : {}),
        ...(acertoAutomaticoGeral ? { acertoAutomaticoGeral: true } : {}),
        rolagem: rolagemTexto,
        atributosUsados: atrNames.join(' + '),
        profBonusTexto: profBonusTexto,
        armaStr: armaStr
    };
}

export function calcularEvasiva({ prof, bonus, minhaFicha, itensEquipados }) {
    let iEvasiva = 0;
    let nomesArmaduras = [];
    itensEquipados.forEach(item => {
        if (item.bonusTipo === 'bonus_evasiva') iEvasiva += (parseFloat(item.bonusValor) || 0);
        if (item.tipo === 'armadura') nomesArmaduras.push(escaparHtml(item.nome));
    });

    // REDUÇÃO(atributo × (1 + 3 × bônus)) e só depois a Proficiência (sem a Ascensão). Sem a base fixa BASE_CA: aqui é a rolagem de defesa.
    let bp = getPoderesDefesa(minhaFicha, 'bonus_evasiva');
    const baseD = reduzirComBonus(getRawBase(minhaFicha, 'destreza'), bonus + bp + iEvasiva);

    let strArmadura = nomesArmaduras.length ? ` equipado com <strong>${nomesArmaduras.join(' e ')}</strong>` : '';

    return {
        total: baseD + prof,
        baseCalc: 'Destreza + bônus (reduzido): +' + baseD + ' | Prof: +' + prof + ' | Fixo: +' + bonus + (bp > 0 ? ' | Forma: +' + bp : '') + (iEvasiva > 0 ? ' | Armadura: +' + iEvasiva : ''),
        armaStr: strArmadura
    };
}

export function calcularResistencia({ prof, bonus, minhaFicha, itensEquipados }) {
    let iResistencia = 0;
    let nomesArmaduras = [];
    itensEquipados.forEach(item => {
        if (item.bonusTipo === 'bonus_resistencia') iResistencia += (parseFloat(item.bonusValor) || 0);
        if (item.tipo === 'armadura') nomesArmaduras.push(escaparHtml(item.nome));
    });

    // REDUÇÃO(atributo × (1 + 3 × bônus)) e só depois a Proficiência (sem a Ascensão). Sem a base fixa BASE_CA: aqui é a rolagem de defesa.
    let bp = getPoderesDefesa(minhaFicha, 'bonus_resistencia');
    const baseD = reduzirComBonus(getRawBase(minhaFicha, 'forca'), bonus + bp + iResistencia);

    let strArmadura = nomesArmaduras.length ? ` equipado com <strong>${nomesArmaduras.join(' e ')}</strong>` : '';

    return {
        total: baseD + prof,
        baseCalc: 'Força + bônus (reduzido): +' + baseD + ' | Prof: +' + prof + ' | Fixo: +' + bonus + (bp > 0 ? ' | Forma: +' + bp : '') + (iResistencia > 0 ? ' | Armadura: +' + iResistencia : ''),
        armaStr: strArmadura
    };
}

export function calcularReducao({ energiaKey, perc, multBase, minhaFicha, itensEquipados, rE }) {
    let iMultEscudo = 0;
    let nomesArmaduras = [];
    itensEquipados.forEach(item => {
        if (item.bonusTipo === 'mult_escudo') iMultEscudo += (parseFloat(item.bonusValor) || 0);
        if (item.tipo === 'armadura') nomesArmaduras.push(escaparHtml(item.nome));
    });

    let keys = energiaKey === 'poder' ? ['mana', 'aura', 'chakra'] : [energiaKey];
    let cReal = 0;
    let bBruto = 0;
    let chk = [];

    for (let i = 0; i < keys.length; i++) {
        let e = keys[i];
        let bEnergia = getBuffs(minhaFicha, e);
        // 🔥 CORREÇÃO: mesma causa-raiz de calcularDreno acima (ver core/vitals.js >
        // getVitalMxDisplay) — "atual" é sempre guardado na escala exibida/comprimida, nunca no
        // bruto de getMaximo, então o gasto calculado sobre o bruto ficava desproporcional ao
        // comparar/subtrair contra "atual".
        let mMax = getVitalMxDisplay(e, minhaFicha);
        // 🩸 Queimado/Sangrando encarecem a Energia gasta para se defender (core/condicoes.js), sem aumentar o Escudo:
        // ele nasce da energia que se escolheu investir (`investido`), não do que os estados fazem perder a mais.
        let investido = Math.floor(mMax * (perc / 100));
        let gt = Math.floor(mMax * (perc / 100) * modificadoresDeEstados(minhaFicha).custoDefesaMult);
        let redBase = (minhaFicha[e] && minhaFicha[e].reducaoCusto) ? parseFloat(minhaFicha[e].reducaoCusto) : 0;
        let red = Math.min(100, redBase + bEnergia.reducaoCusto);
        let cr = Math.floor(gt * (1 - (red / 100)) * fatorCustoDosEstados(minhaFicha, e));
        if ((minhaFicha[e]?.atual || 0) < cr) return { erro: 'Sem energia!' };
        chk.push({ e: e, cr: cr, bb: investido });
    }

    let drenos = [];
    for (let i = 0; i < chk.length; i++) {
        drenos.push({ key: chk[i].e, valor: chk[i].cr });
        cReal += chk[i].cr;
        bBruto += chk[i].bb;
    }

    let pM = getPoderesDefesa(minhaFicha, 'mult_escudo');
    let multFinal = multBase + pM + iMultEscudo;

    let total = Math.floor(bBruto * multFinal);
    let pVit = Math.max(0, contarDigitos(total) - 8);
    let escRed = pVit > 0 ? Math.floor(total / Math.pow(10, pVit)) : total;
    let nDef = energiaKey === 'poder' ? 'PODER TOTAL' : (minhaFicha[energiaKey]?.nome || String(energiaKey).toUpperCase());

    let strArmadura = nomesArmaduras.length ? ` equipado com <strong>${nomesArmaduras.join(' e ')}</strong>` : '';

    return {
        escudoReduzido: escRed,
        vitalidade: pVit,
        detalhe: 'Drenou ' + perc + '% de ' + escaparHtml(nDef) + ' (Gasto: ' + cReal.toLocaleString('pt-BR') + ')' + (pM > 0 ? ' | Buff Forma: +' + pM + 'x' : '') + (iMultEscudo > 0 ? ' | Armadura: +' + iMultEscudo + 'x' : ''),
        armaStr: strArmadura,
        drenos: drenos,
        energiaDrenada: true
    };
}

function formatElemSpan(elemento) {
    let cls = 'elem-' + elemento.toLowerCase()
        .replace(/[áàãâä]/g, 'a').replace(/[éèêë]/g, 'e')
        .replace(/[íìîï]/g, 'i').replace(/[óòõôö]/g, 'o')
        .replace(/[úùûü]/g, 'u').replace(/ç/g, 'c')
        .replace(/[\s\/]+/g, '-');
    return `<span class="${escaparHtml(cls)}">${escaparHtml(elemento.toUpperCase())}</span>`;
}

// 🩸 Estados negativos (core/condicoes.js): Evasiva zera parado/incapacitado e cai pela metade com Lento; Resistência cai pela metade Vulnerável.
export function processarDefesaComCondicoes(ficha, tipoDefesa, caBaseCalculado) {
    if (!ficha || !ficha.condicoes) return caBaseCalculado;
    const m = modificadoresDeEstados(ficha);
    // Multiplicador 1 devolve o valor como veio (sem arredondar).
    if (tipoDefesa === 'evasiva') return m.evasivaMult === 1 ? caBaseCalculado : Math.floor(caBaseCalculado * m.evasivaMult);
    if (tipoDefesa === 'resistencia') return m.resistenciaMult === 1 ? caBaseCalculado : Math.floor(caBaseCalculado * m.resistenciaMult);
    return caBaseCalculado;
}

export function calcularMultiplicadorElemental(ficha, elementoAtaque) {
    if (!ficha || !ficha.afinidades || !elementoAtaque || elementoAtaque === 'fisico') return 1.0;
    const af = ficha.afinidades;
    if (af.imunidades && af.imunidades.includes(elementoAtaque)) return 0.0;
    if (af.vulnerabilidades && af.vulnerabilidades.includes(elementoAtaque)) return 2.0;
    if (af.resistencias && af.resistencias.includes(elementoAtaque)) return 0.5;
    return 1.0;
}

export function calcularEficaciaCura(ficha) {
    if (!ficha) return 1.0;
    
    const multFinal = modificadoresDeEstados(ficha).curaMult;

    // 💚 Cura em % direta (core/curaPercentual.js): cada efeito de cura é uma porcentagem; elas somam e o total multiplica a cura.
    let somaPct = 0;
    const scanCura = (efeitos) => {
        (Array.isArray(efeitos) ? efeitos : []).forEach(e => {
            const pct = percentualDeCura(e);
            if (pct !== null) somaPct += pct;
        });
    };

    // Mesmas fontes que attributes.js > getBuffs lê (Poderes, Modo da Forma, itens e suas Formas, Pactos e suas Formas).
    const scanConfig = (entidade) => { const cfg = efeitosDaConfigAtiva(entidade); if (cfg) { scanCura(cfg.efeitos); scanCura(cfg.efeitosPassivos); } };
    const formaAtiva = (entidade) => (entidade && entidade.formaAtivaId && Array.isArray(entidade.formas) ? entidade.formas.find(f => f && f.id === entidade.formaAtivaId) : null) || null;
    // Poderes pelo mesmo resolvedor do resto da ficha: Forma ativa, Estágio, escala por contador e 🔆 Amplificar entram juntos.
    (ficha.poderes || []).forEach(p => {
        if (!p || itemAnulado(ficha, 'poderes', p.id)) return;
        const r = resolverEfeitosEntidade(p, ficha);
        if (p.ativa) scanCura(r.efeitos);
        scanCura(r.efeitosPassivos);
        scanConfig(p);
    });
    (ficha.inventario || []).forEach(i => {
        if (!i || !i.equipado) return;
        const forma = formaAtiva(i);
        if (!forma || forma.acumulaFormaBase !== false) { scanCura(efeitosAtivosDoItem(i)); scanCura(i.efeitosPassivos); }
        if (forma) {
            if (efeitosDaConfigAtiva(i)) scanConfig(i);
            else { scanCura(forma.efeitos); scanCura(forma.efeitosPassivos); }
        }
    });
    (ficha.seresSelados || []).forEach(ser => {
        if (!ser || !ser.ativo) return;
        // O resolvedor já junta a Forma ativa do Pacto (sem Config); o Modo (Config) entra à parte, como nos Poderes.
        const r = resolverEfeitosEntidade(ser, ficha);
        scanCura(r.efeitos);
        scanCura(r.efeitosPassivos);
        scanConfig(ser);
    });
    (ficha.passivas || []).forEach(p => scanCura(p.efeitos));
    // Classe, buffs temporários de Suporte, Suporte passivo, Combos, Entropia e EA: os mesmos efeitos que o resto da ficha lê.
    scanCura(getEfeitosDeClasse(ficha));

    return multFinal * fatorDaCuraPercentual(somaPct) * menorFatorCuraReduzida(ficha);
}