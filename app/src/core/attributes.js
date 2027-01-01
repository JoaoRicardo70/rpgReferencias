import useStore, { sanitizarNome } from '../stores/useStore';
import { isFisico, isEnergia, tratarUnico } from './utils.js';
import { resolverEfeitosEntidade } from './efeitos-resolver.js';
import { efeitosDeCombos } from './combos.js';
import { efeitosDaEntropia } from './entropia.js';
import { efeitosDeBuffsTemporarios, efeitosDeSuportePassivo } from './suporte.js';
import { efeitosDaArmaEspiritual } from './armaEspiritualEfeitos.js';
import { efeitosAtivosDoItem, efeitosDaConfigAtiva } from './efeitosItem.js';
import { atributoAnulado, itemAnulado } from './anulacao.js';
import { semMultiplicadoresDePoder } from './multiplicadorComoPoder.js';
import { ehPropriedadeMultiplicador, passaQuandoMultiplicador, montarContextoDeCombate } from './efeitosCondicionais.js';
import { getEfeitosFixosDeClasse, removerEfeitosLegados, ehBerserker, calcularGanhoBerserker, registrarResolvedorNivelClasse, getNivelClasse } from './classesMecanicas.js';

// 📖 Classes cadastradas no Compêndio da MESA INTEIRA — a mesma leitura que a tela do Compêndio faz
// (todos os personagens, e por último os da própria ficha). Antes só valia UMA ficha (a do Mestre,
// ou a primeira da mesa que tivesse override), então Ficha e Mapa podiam enxergar classes
// diferentes. Em cache pela identidade dos objetos: getBuffs chama isso o tempo todo.
let cacheClasses = { personagens: undefined, minha: undefined, valor: {} };

function getClassesRegistradas(state) {
    const minha = state.minhaFicha?.compendioOverrides;
    if (cacheClasses.personagens === state.personagens && cacheClasses.minha === minha) return cacheClasses.valor;
    const valor = {};
    if (state.personagens) {
        Object.values(state.personagens).forEach(p => {
            if (p && p.compendioOverrides && p.compendioOverrides.classes) Object.assign(valor, p.compendioOverrides.classes);
        });
    }
    if (minha && minha.classes) Object.assign(valor, minha.classes);
    cacheClasses = { personagens: state.personagens, minha, valor };
    return valor;
}

// 👑 Grands e Candidatos a Grand de cada Classe (Compêndio > Trono da Ascensão), também lidos da mesa
// inteira: chaves `${classe}_${mesa}` (titular), `${classe}_${mesa}_candidatos` (lista de nomes).
let cacheGrands = { personagens: undefined, minha: undefined, valor: {} };

function getGrandsRegistrados(state) {
    const minha = state.minhaFicha?.compendioOverrides;
    if (cacheGrands.personagens === state.personagens && cacheGrands.minha === minha) return cacheGrands.valor;
    const valor = {};
    if (state.personagens) {
        Object.values(state.personagens).forEach(p => {
            if (p && p.compendioOverrides && p.compendioOverrides.grands) Object.assign(valor, p.compendioOverrides.grands);
        });
    }
    if (minha && minha.grands) Object.assign(valor, minha.grands);
    cacheGrands = { personagens: state.personagens, minha, valor };
    return valor;
}

// A ficha não guarda o próprio nome: acha pelo dono (minha ficha) ou pela identidade na mesa.
function getNomeDaFicha(ficha, state) {
    if (!ficha) return null;
    const mesmo = (outra) => !!outra && (outra === ficha || (!!ficha.bio && outra.bio === ficha.bio));
    if (mesmo(state.minhaFicha)) return state.meuNome || null;
    const entradas = state.personagens ? Object.entries(state.personagens) : [];
    for (let i = 0; i < entradas.length; i++) { if (mesmo(entradas[i][1])) return entradas[i][0]; }
    return null;
}

// 'grand' | 'candidato' | 'comum' da ficha na Classe `classeId`. NPC vale em qualquer mesa onde o
// Mestre o tenha nomeado.
export function getNivelDaFichaNaClasse(ficha, classeId) {
    if (!ficha || !classeId) return 'comum';
    const state = useStore.getState();
    const grands = getGrandsRegistrados(state);
    const nomeBruto = getNomeDaFicha(ficha, state);
    if (!nomeBruto) return 'comum';
    const nome = sanitizarNome(nomeBruto);
    const mesaFicha = (ficha.bio && ficha.bio.mesa) || 'presente';
    const mesas = mesaFicha === 'npc' ? ['presente', 'futuro', 'npc'] : [mesaFicha];
    // Nomes do Compêndio vêm das chaves de personagens (já sanitizadas): compara dos dois lados sanitizado.
    const mesmoNome = (outro) => typeof outro === 'string' && sanitizarNome(outro) === nome;
    const nivelEm = (id) => {
        if (mesas.some(m => mesmoNome(grands[`${id}_${m}`]))) return 'grand';
        if (mesas.some(m => (grands[`${id}_${m}_candidatos`] || []).some(mesmoNome))) return 'candidato';
        return 'comum';
    };
    const nivel = nivelEm(classeId);
    if (nivel !== 'comum') return nivel;
    // Alter Ego / Pretender: o nível vem da PRÓPRIA Classe (alterego/pretender) e vale para a Classe vestida;
    // o Grand deles ainda não tem benefícios próprios definidos, então usa os de Candidato.
    const classeBase = String((ficha.bio && ficha.bio.classe) || '').toLowerCase();
    if ((classeBase === 'alterego' || classeBase === 'pretender') && classeBase !== classeId) {
        return nivelEm(classeBase) === 'comum' ? 'comum' : 'candidato';
    }
    return 'comum';
}

registrarResolvedorNivelClasse(getNivelDaFichaNaClasse);

// Dados da Classe cadastrados/editados no Compêndio da mesa (ex.: habilidade exclusiva do Grand).
export function getDadosClasseRegistrada(classeId) {
    const d = getClassesRegistradas(useStore.getState())[classeId];
    return d && !d.deletado ? d : null;
}

export function getEfeitosDeClasse(ficha) {
    // 🥋 Buffs de Combos/Follow Ups (core/combos.js) entram aqui para valer em tudo que lê os efeitos da ficha (dano, acerto, CA, Ações...), com ou sem classe.
    // ✨ Buffs temporários de Suporte (core/suporte.js) entram junto: valem em tudo que lê os efeitos da ficha.
    // ⚔️ Buffs do estado em vigor da Arma Espiritual e ✨ buffs de Suporte passivo (sempre ligados) entram junto.
    // 🌀 Entropia da Entidade (core/entropia.js): buff narrativo aplicado só pelo Mestre; as ativas entram junto, em tudo que lê os efeitos.
    const efeitosCombo = [...efeitosDeCombos(ficha), ...efeitosDaEntropia(ficha), ...efeitosDeBuffsTemporarios(ficha), ...efeitosDeSuportePassivo(ficha), ...efeitosDaArmaEspiritual(ficha)];
    let classeHeroica = (ficha && ficha.bio && ficha.bio.classe) ? String(ficha.bio.classe).toLowerCase() : '';
    let subClasse = (ficha && ficha.bio && ficha.bio.subClasse) ? String(ficha.bio.subClasse).toLowerCase() : '';

    if (!classeHeroica) return efeitosCombo;

    const classesRegistradas = getClassesRegistradas(useStore.getState());
    const dadosDe = (id) => { const d = classesRegistradas[id]; return (d && !d.deletado && Array.isArray(d.efeitosMatematicos)) ? removerEfeitosLegados(id, d.efeitosMatematicos) : []; };

    let efeitos = dadosDe(classeHeroica);

    if ((classeHeroica === 'alterego' || classeHeroica === 'pretender') && subClasse) {
        efeitos = [...efeitos, ...dadosDe(subClasse)];
    }

    // 🛡️ Mecânicas de classe em código (core/classesMecanicas.js): valem pra TODA ficha da classe,
    // sem depender do Compêndio — a Ficha e o Mapa sempre enxergam o mesmo bônus.
    return [...efeitos, ...getEfeitosFixosDeClasse(ficha), ...efeitosCombo];
}

export function getBuffs(ficha, statKey, ignorarPassivas = false, avoidLoop = false, ignorarPoderes = false) {
    // reducaoCustoEscopo: Reduções de Custo que só valem para técnicas de um elemento/categoria/polaridade (core/reducaoCustoEscopo.js).
    let buffs = { base: 0, mbase: 0, mgeral: 0, mformas: 0, mabs: 0, munico: [], reducaoCusto: 0, reducaoCustoEscopo: [], regeneracao: 0, fontesMgeral: [] };
    let hasBuff = { mbase: false, mgeral: false, mformas: false, mabs: false };

    if (!ficha || !statKey) {
        buffs.mbase = 1.0; buffs.mgeral = 1.0; buffs.mformas = 1.0; buffs.mabs = 1.0;
        buffs._hasBuff = hasBuff;
        return buffs;
    }

    let sK = String(statKey).toLowerCase();
    // 🚫 Atributo anulado (core/anulacao.js): fica só com a base, sem nenhum bônus nem multiplicador até o próximo turno do portador.
    if (atributoAnulado(ficha, sK)) {
        buffs.mbase = 1.0; buffs.mgeral = 1.0; buffs.mformas = 1.0; buffs.mabs = 1.0;
        buffs._hasBuff = hasBuff;
        buffs._anulado = true;
        return buffs;
    }
    let isStatFisico = ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaesp', 'carisma', 'stamina', 'constituicao'].includes(sK);
    let isStatEnergia = ['mana', 'aura', 'chakra', 'corpo'].includes(sK);

    let maxFuriaVal = 0;
    // Fúria que vem da CLASSE Berserker (core/classesMecanicas.js): usa a escada própria dela.
    let furiaDeClasse = false;

    // Multiplicador com "quando" (core/efeitosCondicionais.js): o contexto de combate só é montado na primeira vez que aparece um.
    let contextoMult = null;
    const processarEfeitos = (efeitos, origemNome) => {
        if (!efeitos) return;
        for (let j = 0; j < efeitos.length; j++) {
            let e = efeitos[j];
            if (!e) continue;
            let prop = (e.propriedade || '').toLowerCase();
            if (e.quando && ehPropriedadeMultiplicador(prop)) {
                if (!contextoMult) contextoMult = montarContextoDeCombate(ficha);
                if (!passaQuandoMultiplicador(e, contextoMult)) continue;
            }
            let atr = (e.atributo || '').toLowerCase();
            let val = parseFloat(e.valor);
            
            if (isNaN(val)) val = prop.startsWith('m') ? 1.0 : 0;

            let afeta = (atr === sK) ||
                (atr === 'todos_status' && (isStatFisico || sK === 'status')) ||
                (atr === 'todas_energias' && isStatEnergia) ||
                (atr === 'geral') ||
                (atr === 'dano' && sK === 'dano');

            if (afeta) {
                if (prop === 'furia_berserker') {
                    if (e.origemClasse) furiaDeClasse = true;
                    else if (val > maxFuriaVal) maxFuriaVal = val;
                }
                else if (prop === 'base') buffs.base += val;
                else if (prop === 'mbase') { buffs.mbase += val; hasBuff.mbase = true; }
                else if (prop === 'mgeral') { 
                    buffs.mgeral += val; 
                    hasBuff.mgeral = true; 
                    buffs.fontesMgeral.push(`[${origemNome}] +${val}x`); 
                }
                else if (prop === 'mformas') { buffs.mformas += val; hasBuff.mformas = true; }
                else if (prop === 'mabs') { buffs.mabs += val; hasBuff.mabs = true; }
                else if (prop === 'munico') buffs.munico.push(val);
                else if (prop === 'reducaocusto') {
                    if (e.escopo) buffs.reducaoCustoEscopo.push({ escopo: e.escopo, valor: val, origem: origemNome });
                    else buffs.reducaoCusto += val;
                }
                else if (prop === 'regeneracao') buffs.regeneracao += val;
            }
        }
    };

    if (!ignorarPoderes && ficha.poderes) {
        for (let i = 0; i < ficha.poderes.length; i++) {
            let p = ficha.poderes[i];
            if (!p) continue;
            // 🚫 Habilidade anulada por alguém: nem os efeitos ativos nem os passivos dela contam até o próximo turno do portador.
            if (itemAnulado(ficha, 'poderes', p.id)) continue;
            let resolved = resolverEfeitosEntidade(p, ficha);
            // ⚡ Multiplicador de Status/Vida/Energia/Dano de Poder não multiplica mais o Status: vale como Poder direto
            // (core/multiplicadorComoPoder.js, lido em core/poder.js > getPoderDiretoMultiplier). Bônus fixos continuam aqui.
            if (p.ativa) processarEfeitos(semMultiplicadoresDePoder(resolved.efeitos), `Poder: ${p.nome}`);
            processarEfeitos(semMultiplicadoresDePoder(resolved.efeitosPassivos), `Poder(Pass): ${p.nome}`);
            // Modo (Config) da Forma Mística ativa do Poder; sem Forma ativa não entra nada.
            const cfgForma = efeitosDaConfigAtiva(p);
            if (cfgForma) {
                processarEfeitos(semMultiplicadoresDePoder(cfgForma.efeitos), `[Forma] ${p.nome}`);
                processarEfeitos(semMultiplicadoresDePoder(cfgForma.efeitosPassivos), `[Forma Passiva] ${p.nome}`);
            }
        }
    }

    if (ficha.inventario) {
        for (let i = 0; i < ficha.inventario.length; i++) {
            let item = ficha.inventario[i];
            if (item && item.equipado) {
                let applyBase = true;
                let activeForm = null;

                if (item.formaAtivaId && item.formas) {
                    activeForm = item.formas.find(f => f.id === item.formaAtivaId);
                    if (activeForm && activeForm.acumulaFormaBase === false) {
                        applyBase = false;
                    }
                }

                if (applyBase) {
                    processarEfeitos(efeitosAtivosDoItem(item), `Item: ${item.nome}`);
                    if (item.efeitosPassivos) processarEfeitos(item.efeitosPassivos, `Item(Pass): ${item.nome}`);
                }

                if (activeForm) {
                    let activeConfig = null;
                    if (item.configAtivaId) {
                        activeConfig = (activeForm.configs || []).find(c => c.id === item.configAtivaId);
                    }
                    if (!activeConfig && activeForm.configs && activeForm.configs.length > 0) {
                        activeConfig = activeForm.configs[0];
                    }

                    if (activeConfig) {
                        if (activeConfig.efeitos) processarEfeitos(activeConfig.efeitos, `[Bankai] ${activeForm.nome || ''} - ${activeConfig.nome || ''}`);
                        if (activeConfig.efeitosPassivos) processarEfeitos(activeConfig.efeitosPassivos, `[Bankai Passivo] ${activeForm.nome || ''} - ${activeConfig.nome || ''}`);
                    } else {
                        if (activeForm.efeitos) processarEfeitos(activeForm.efeitos, `[Bankai] ${activeForm.nome || ''}`);
                        if (activeForm.efeitosPassivos) processarEfeitos(activeForm.efeitosPassivos, `[Bankai Passivo] ${activeForm.nome || ''}`);
                    }
                }
            }
        }
    }

    // 🔥 LER OS SERES SELADOS E AS SUAS FORMAS 🔥
    if (ficha.seresSelados) {
        for (let i = 0; i < ficha.seresSelados.length; i++) {
            let ser = ficha.seresSelados[i];
            if (ser && ser.ativo) {
                let resolved = resolverEfeitosEntidade(ser, ficha);
                if (resolved.efeitos) processarEfeitos(resolved.efeitos, `[Pacto] ${ser.nome}`);
                if (resolved.efeitosPassivos) processarEfeitos(resolved.efeitosPassivos, `[Pacto Passivo] ${ser.nome}`);

                // Lê as Formas do Ser Selado (Modos de Jinchuuriki/Sincronização)
                if (ser.formaAtivaId && ser.formas) {
                    let activeForm = ser.formas.find(f => f.id === ser.formaAtivaId);
                    if (activeForm) {
                        let activeConfig = null;
                        if (ser.configAtivaId) {
                            activeConfig = (activeForm.configs || []).find(c => c.id === ser.configAtivaId);
                        }
                        if (!activeConfig && activeForm.configs && activeForm.configs.length > 0) {
                            activeConfig = activeForm.configs[0];
                        }

                        if (activeConfig) {
                            if (activeConfig.efeitos) processarEfeitos(activeConfig.efeitos, `[Forma Entidade] ${activeForm.nome || ''} - ${activeConfig.nome || ''}`);
                            if (activeConfig.efeitosPassivos) processarEfeitos(activeConfig.efeitosPassivos, `[Forma Entidade Passiva] ${activeForm.nome || ''} - ${activeConfig.nome || ''}`);
                        } else {
                            if (activeForm.efeitos) processarEfeitos(activeForm.efeitos, `[Forma Entidade] ${activeForm.nome || ''}`);
                            if (activeForm.efeitosPassivos) processarEfeitos(activeForm.efeitosPassivos, `[Forma Entidade Passiva] ${activeForm.nome || ''}`);
                        }
                    }
                }
            }
        }
    }

    if (!ignorarPassivas && ficha.passivas) {
        for (let i = 0; i < ficha.passivas.length; i++) {
            let p = ficha.passivas[i];
            if (p && p.efeitos) processarEfeitos(p.efeitos, `Passiva: ${p.nome}`);
        }
    }

    processarEfeitos(getEfeitosDeClasse(ficha), `Classe Mística`);

    if ((maxFuriaVal > 0 || furiaDeClasse) && !avoidLoop) {
        // 🩸 Vida pode ter várias "Break Bars" (ver core/vitals.js > getTetoVida/calcularBarrasVida),
        // mas o TOTAL de Vida (soma de todas as barras) é SEMPRE igual ao máximo ESTÁVEL bruto (sem
        // Formas, pra uma Forma temporária nunca fazer surgir/sumir uma barra sozinha) — a mecânica
        // de barras só reparte visualmente esse total, nunca o infla. A fração perdida pra Fúria
        // Berserker precisa considerar esse TOTAL, senão a barra da frente vazia já contaria como
        // "quase morto" mesmo com reservas cheias sobrando.
        let maxVida = getMaximoSemFormas(ficha, 'vida', true) || 0;
        let atualVida = ficha.vida?.atual ?? maxVida;

        let percLost = maxVida > 0 ? Math.max(0, ((maxVida - atualVida) / maxVida) * 100) : 0;
        
        let furiaMax = (ficha.combate && ficha.combate.furiaMax) !== undefined 
                        ? parseFloat(ficha.combate.furiaMax) 
                        : 0;
                        
        let percEfetivo = Math.floor(Math.max(percLost, furiaMax));
        
        let multiplicadorGanho = 0;
        if (furiaDeClasse && ehBerserker(ficha)) {
            multiplicadorGanho = calcularGanhoBerserker(percEfetivo, getNivelClasse(ficha));
            // Fúria de poder/item/pacto junto com a da classe: vale a maior.
            if (maxFuriaVal > 0) multiplicadorGanho = Math.max(multiplicadorGanho, percEfetivo === 1 ? maxFuriaVal : (percEfetivo >= 2 ? percEfetivo : 0));
        } else if (percEfetivo === 1) {
            multiplicadorGanho = maxFuriaVal; 
        } else if (percEfetivo >= 2) {
            multiplicadorGanho = percEfetivo; 
        }
        
        buffs.mgeral += multiplicadorGanho;
        if (multiplicadorGanho > 0) {
            hasBuff.mgeral = true;
            buffs.fontesMgeral.push(`[Fúria Berserker] +${multiplicadorGanho}x`); 
        }
    }

    if (!hasBuff.mbase) buffs.mbase = 1.0;
    if (!hasBuff.mgeral) buffs.mgeral = 1.0;
    if (!hasBuff.mformas) buffs.mformas = 1.0;
    if (!hasBuff.mabs) buffs.mabs = 1.0;

    buffs._hasBuff = hasBuff;
    return buffs;
}

export function getPoderesDefesa(ficha, tipo) {
    let t = 0;
    if (!ficha) return 0;
    
    if (ficha.poderes) {
        for (let i = 0; i < ficha.poderes.length; i++) {
            let p = ficha.poderes[i];
            if (p && p.ativa && !itemAnulado(ficha, 'poderes', p.id)) {
                let resolved = resolverEfeitosEntidade(p, ficha);
                for (let j = 0; j < resolved.efeitos.length; j++) {
                    if (resolved.efeitos[j] && (resolved.efeitos[j].propriedade || '').toLowerCase() === tipo) {
                        t += (parseFloat(resolved.efeitos[j].valor) || 0);
                    }
                }
            }
        }
    }

    if (ficha.seresSelados) {
        for (let i = 0; i < ficha.seresSelados.length; i++) {
            let ser = ficha.seresSelados[i];
            if (ser && ser.ativo) {
                let resolved = resolverEfeitosEntidade(ser, ficha);
                for (let j = 0; j < resolved.efeitos.length; j++) {
                    if (resolved.efeitos[j] && (resolved.efeitos[j].propriedade || '').toLowerCase() === tipo) {
                        t += (parseFloat(resolved.efeitos[j].valor) || 0);
                    }
                }
                if (ser.formaAtivaId && ser.formas) {
                    let activeForm = ser.formas.find(f => f.id === ser.formaAtivaId);
                    if (activeForm && activeForm.efeitos) {
                        for (let j = 0; j < activeForm.efeitos.length; j++) {
                            if (activeForm.efeitos[j] && (activeForm.efeitos[j].propriedade || '').toLowerCase() === tipo) {
                                t += (parseFloat(activeForm.efeitos[j].valor) || 0);
                            }
                        }
                    }
                }
            }
        }
    }
    
    let efeitosClasse = getEfeitosDeClasse(ficha);
    for (let j = 0; j < efeitosClasse.length; j++) {
        if ((efeitosClasse[j].propriedade || '').toLowerCase() === tipo) {
            t += (parseFloat(efeitosClasse[j].valor) || 0);
        }
    }
    
    return t;
}

export function getPoderTotalDaAbaPoderes(ficha, statKey) {
    let b = getBuffs(ficha, statKey);
    let mU = 1.0;
    for (let i = 0; i < b.munico.length; i++) mU *= b.munico[i];

    let mB = b._hasBuff.mbase ? b.mbase : 1.0;
    let mG = b._hasBuff.mgeral ? b.mgeral : 1.0;
    let mF = b._hasBuff.mformas ? b.mformas : 1.0;
    let mA = b._hasBuff.mabs ? b.mabs : 1.0;

    return mB * mG * mF * mA * mU;
}

export function isStatBuffed(ficha, statKey) {
    if (statKey === 'status') {
        let sFisicos = ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];
        for (let i = 0; i < sFisicos.length; i++) {
            if (getPoderTotalDaAbaPoderes(ficha, sFisicos[i]) > 1.0) return true;
        }
        return false;
    } else {
        return getPoderTotalDaAbaPoderes(ficha, statKey) > 1.0;
    }
}

// 🔥 Sanitização de segurança: strings vindas de campos formatados (ex: "260.000.000",
// com pontos como separador de milhar) truncam no parseFloat no primeiro ponto extra.
// Números já limpos (type number) passam direto, sem qualquer conversão.
function sanitizarBaseNumerica(valor) {
    if (typeof valor === 'number') return valor;
    if (valor === null || valor === undefined || valor === '') return 0;
    // Notação científica colada de planilha ("4.3e8") é lida como número; o resto segue o caminho do separador de milhar.
    if (/^\s*[+-]?\d+(\.\d+)?e[+-]?\d+\s*$/i.test(String(valor))) { const n = Number(valor); return Number.isFinite(n) ? n : 0; }
    const limpo = parseInt(String(valor).replace(/\./g, ''), 10);
    return isNaN(limpo) ? 0 : limpo;
}

export function getRawBase(ficha, statKey) {
    if (!ficha || !statKey) return 0;
    let s = ficha[statKey];
    return (s && s.base) ? sanitizarBaseNumerica(s.base) : 0;
}

export function getEfetivoBase(ficha, statKey, avoidLoop = false, buffsCache = null) {
    let rawBase = getRawBase(ficha, statKey);
    if (isNaN(rawBase)) rawBase = 0;
    return rawBase + (buffsCache || getBuffs(ficha, statKey, false, avoidLoop)).base;
}

export function getMultiplicadorTotal(ficha, k, avoidLoop = false, buffsCache = null) {
    if (!ficha || !k) return 1.0;
    if (atributoAnulado(ficha, k)) return 1.0; // 🚫 anulado: nem os multiplicadores da própria ficha valem
    let s = ficha[k] || {};
    let b = buffsCache || getBuffs(ficha, k, false, avoidLoop);

    const calcAdd = (fichaVal, buffSum, hasBuffFlag) => {
        let v = parseFloat(fichaVal) || 1.0;
        if (!hasBuffFlag) return v; 
        return (v === 1.0 ? 0 : v) + buffSum; 
    };

    let mB = calcAdd(s.mBase, b.mbase, b._hasBuff.mbase);
    let mG = calcAdd(s.mGeral, b.mgeral, b._hasBuff.mgeral);
    let mF = calcAdd(s.mFormas, b.mformas, b._hasBuff.mformas);
    let mA = calcAdd(s.mAbsoluto, b.mabs, b._hasBuff.mabs);

    let u1 = tratarUnico(s.mUnico || "1.0");
    let uniFicha = 1.0;
    for (let i = 0; i < u1.length; i++) { uniFicha *= u1[i]; }

    let mU = 1.0;
    for (let i = 0; i < b.munico.length; i++) mU *= b.munico[i];

    return mB * mG * mF * mA * uniFicha * mU;
}

export function getMaximo(ficha, k, avoidLoop = false, buffsCache = null) {
    let buffs = buffsCache || getBuffs(ficha, k, false, avoidLoop);
    let b = getEfetivoBase(ficha, k, avoidLoop, buffs);
    let mult = getMultiplicadorTotal(ficha, k, avoidLoop, buffs);
    let mx = Math.floor(b * mult);
    return isNaN(mx) ? 0 : mx;
}

// 🔥 Réplica de getMultiplicadorTotal/getMaximo, só que com o multiplicador de Formas (mF) travado
// em 1.0 — ou seja, "quanto este vital vale SEM nenhuma Forma ativa/temporária" (estático ou via
// buff, tanto faz — ambos entram no mesmo eixo "mformas"). Usada por core/vitals.js pra decidir a
// ESCALA DE NOTAÇÃO de exibição (calcVitalScale) com base só no que é ESTÁVEL do personagem
// (Prestígio, equipamento permanente, etc.), nunca no que uma Forma temporária adiciona — assim
// ativar/desativar uma Forma nunca muda a "casa decimal" que a Ficha usa pra mostrar o número,
// só o valor exibido DENTRO dessa escala (que cresce ou volta ao normal, nunca "pula" de notação
// e aparenta ter encolhido). Ver core/vitals.js > rescalarVitaisProporcional/calcVitalScale.
export function getMultiplicadorTotalSemFormas(ficha, k, avoidLoop = false, buffsCache = null) {
    if (!ficha || !k) return 1.0;
    if (atributoAnulado(ficha, k)) return 1.0; // 🚫 anulado: nem os multiplicadores da própria ficha valem
    let s = ficha[k] || {};
    let b = buffsCache || getBuffs(ficha, k, false, avoidLoop);

    const calcAdd = (fichaVal, buffSum, hasBuffFlag) => {
        let v = parseFloat(fichaVal) || 1.0;
        if (!hasBuffFlag) return v;
        return (v === 1.0 ? 0 : v) + buffSum;
    };

    let mB = calcAdd(s.mBase, b.mbase, b._hasBuff.mbase);
    let mG = calcAdd(s.mGeral, b.mgeral, b._hasBuff.mgeral);
    // mF fica de fora de propósito — este é o único ponto de diferença com getMultiplicadorTotal.
    let mA = calcAdd(s.mAbsoluto, b.mabs, b._hasBuff.mabs);

    let u1 = tratarUnico(s.mUnico || "1.0");
    let uniFicha = 1.0;
    for (let i = 0; i < u1.length; i++) { uniFicha *= u1[i]; }

    let mU = 1.0;
    for (let i = 0; i < b.munico.length; i++) mU *= b.munico[i];

    return mB * mG * mA * uniFicha * mU;
}

export function getMaximoSemFormas(ficha, k, avoidLoop = false, buffsCache = null) {
    let buffs = buffsCache || getBuffs(ficha, k, false, avoidLoop);
    let b = getEfetivoBase(ficha, k, avoidLoop, buffs);
    let mult = getMultiplicadorTotalSemFormas(ficha, k, avoidLoop, buffs);
    let mx = Math.floor(b * mult);
    return isNaN(mx) ? 0 : mx;
}