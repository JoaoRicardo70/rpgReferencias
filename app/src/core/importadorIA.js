// ==========================================
// 🔮 CÍRCULO DE INVOCAÇÃO (IA) — lógica pura. O jogador cola o texto original de uma Habilidade/Forma/Poder (do Google Docs),
// copia o prompt gerado, leva a uma IA e cola de volta o JSON. Aqui: monta o prompt (com as listas REAIS de atributos,
// propriedades e estados do sistema), lê a resposta da IA (que costuma vir com ```json e texto em volta), valida cada item com
// o mesmo normalizarPoder da Sexta-Feira e prepara a PRÉVIA que o jogador revisa antes de gravar.
// ==========================================
import { prepararHabilidadeImportada, temDadoDeUso, temConteudo, selosDaPrevia, CAMPOS_HABILIDADE_PROMPT } from './importadorHabilidades';
import { LIMITE_HABILIDADES } from './habilidadesPoder';
import { ESTADOS } from './condicoes';
import { IDS_DE_TESTE } from './listaDeTestes';
import { CATEGORIAS_ALVO } from './alvoDano';
import { aplicarExcecaoRaca, ehHabilidadeDeRaca, racasAcessoPadraoParaFicha, normalizarRacasAcesso } from './racas';
import { verificarAcessoHabilidadeRaca } from './racasAcesso';
import { CATEGORIAS_PODER as LISTA_CATEGORIAS, IDS_CATEGORIA_PODER, idCategoriaPoder, categoriaLiberadaNaFicha } from './categoriasPoder';
import { lerCustosPorTurno, custoPorTurnoParaSalvar } from './custoPorTurno';
import { normalizarUsos } from './usosPoder';
import { normalizarRecargaConfig } from './recargaPoder';
import { ATRIBUTOS_EFEITO, PROPRIEDADES_EFEITO, normalizarPoder, resumirProposta } from './sextaFeiraCriacao';
import { ATRIBUTOS_COM_QUANDO, normalizarQuando, normalizarQuandoMultiplicador } from './efeitosCondicionais';
import { ATRIBUTO_DANO_DADOS, normalizarValorDanoDados, dadoDoEfeito } from './danoDados';
import { EVENTOS_GATILHO, ACOES_GATILHO, LIMITE_GATILHOS_POR_FONTE, LIMITE_ACOES_POR_GATILHO, LIMITE_LINHAS_TABELA, LIMITE_OPCOES_ESCOLHA } from './gatilhos';
import { lerGatilhosDaIA, marcarGatilhosPendentes, gatilhoFaltaResponder, decidirModoDoGatilho, finalizarGatilho } from './gatilhosImportacao';
import { referenciasParaCopia } from './requisitosHabilidade.js';
import { normalizarUsoHabilidade } from './usoHabilidade.js';
import { converterEfeitoDeCura } from './curaPercentual';

export const ROTULO_CATEGORIA = Object.fromEntries(LISTA_CATEGORIAS.map(c => [c.id, c.nome]));

// O que a IA precisa saber para escolher entre as categorias especiais.
const EXPLICACAO_CATEGORIA = {
    habilidadeRaca: 'Habilidade de Raça = habilidade que só quem tem certa Raça possui (Zenkai dos Saiyajins, Regeneração dos Namekuseijins...); NÃO informe quais Raças têm acesso, o Mestre define',
    ocular: 'Poderes Oculares = olhos/dojutsu (Sharingan, Rinnegan, Byakugan e parecidos)',
    infinity: 'Infinity = manipulação conceitual absoluta',
    singularidade: 'Singularidade = anomalia máxima irrepetível (impossível de copiar)',
};

// Categorias que o prompt pode oferecer: as 3 básicas, a aba aberta e, se a ficha for conhecida, só as liberadas nela.
function categoriasDoPrompt(padrao, ficha) {
    // Habilidade de Raça só é oferecida à IA com a própria aba aberta (quem tem acesso é decisão do Mestre).
    return IDS_CATEGORIA_PODER.filter(id => (id !== 'habilidadeRaca' || padrao === 'habilidadeRaca') && (id === padrao || ['habilidade', 'forma', 'poder'].includes(id) || !ficha || categoriaLiberadaNaFicha(id, ficha)));
}

// Multiplicadores (xN no dano, xN em status, xN em Poder Direto...) das fichas antigas NÃO são importados por enquanto: foram
// pensados para outra escala (o multiplicador de dano virou aumento de Poder Calculado). Ficam nas notas, para o jogador decidir.
export const PROPRIEDADES_NAO_IMPORTADAS = ['mbase', 'mgeral', 'mformas', 'mabs', 'munico'];

// 'dano' não tem efeito no Grimório (os multiplicadores de dano só entram no Poder Calculado e o editor já esconde esse atributo).
export const ATRIBUTOS_NAO_IMPORTADOS = ['dano'];

const LIMITE_NOTAS = 4000;

export function montarPromptImportacao(texto, categoria = 'habilidade', ficha = null) {
    const rotulo = ROTULO_CATEGORIA[categoria] || ROTULO_CATEGORIA.habilidade;
    const padrao = ROTULO_CATEGORIA[categoria] ? categoria : 'habilidade';
    return `Atue como extrator de dados de um sistema de RPG.
Transforme TODAS as ${rotulo.toLowerCase()} do texto abaixo em itens do array "poderes", UM item por habilidade (não junte, não resuma, não pule nenhuma).
Mesmo que usem fogo, gelo ou magia, COLOQUE em "poderes": o usuário quer registrá-las nesta aba.

CAMPOS DE CADA ITEM
- "nome" e "descricao" (copie o texto original da habilidade, sem resumir).
- "categoria": ${categoriasDoPrompt(padrao, ficha).map(id => `"${id}"`).join(', ')} (se o texto não disser, use "${padrao}"). ${categoriasDoPrompt(padrao, ficha).filter(id => EXPLICACAO_CATEGORIA[id]).map(id => EXPLICACAO_CATEGORIA[id]).join('; ')}${categoriasDoPrompt(padrao, ficha).some(id => EXPLICACAO_CATEGORIA[id]) ? '. Só use essas categorias especiais se o texto deixar claro.' : ''}
- "danoQtd" e "danoFaces": "15d6" vira 15 e 6. Sem dano: 0 e 0.
- "dadosExtra" (opcional): quando o dano rola MAIS DE UM tipo de dado ("100d4+25d10", "138d4+29d6+20d8+77d10"), ponha o primeiro em danoQtd/danoFaces e os outros aqui: [{"qtd":25,"faces":10}]. Sem dados extras, omita.
- "dadoPorAlvo" (opcional): dado somado por alvo atingido ALÉM do primeiro num ataque de Área ("o dano aumenta em 2d6 por inimigo afetado" = "2d6").
- "seBloqueado" (opcional): golpe que ainda machuca quem o BLOQUEIA ("se bloqueado, causa metade do dano e efeitos reduzidos" = {"dano":50,"efeitos":"reduzidos"}). "dano" = % que passa; "efeitos": "reduzidos" | "nenhum" | "inteiros".
- "dadoPorCusto" (opcional): dado somado a cada N% de energia gastos ACIMA do custo mínimo ("a cada 1% de energia gasta a mais, +1d10" = {"dado":"1d10","cada":1}); exige custo máximo ("custoPercentualMax").
- "statusFatores" (opcional): quando o dano soma N x um atributo ("3*dex", "8*str", "3*PM"): {"destreza":3} (chaves: forca, destreza, inteligencia, sabedoria, energiaEsp, carisma, stamina, constituicao; PM/poder mágico = inteligencia, presença = carisma). Termos que você não sabe mapear (ex.: "att") NÃO entram: vão para "naoAplicado". Esse fator vale SÓ no dano.
- "custoPercentual": custo em % das energias, se o texto disser (senão 0). "alcance" e "area": em quadrados (senão 0).
- "tipoAcao": "acao", "bonus", "reacao", "movimento", "livre" ou "" se não estiver claro.
- "uso" (opcional): "ataque" se a habilidade é um golpe usado uma vez (entra no próximo ataque); "infusao" se ela é usada com Ação Bônus para somar o dano ao ataque ("infunde", "imbui a arma", "adiciona ao próximo ataque"); omita nos outros casos (liga/desliga).
- "nasceDe" (opcional): de onde a habilidade NASCE, só se o texto disser ("variação do Chidori", "derivada de", "técnica do Mangekyo Sharingan", "do Pacto com X"): {"tipo":"poder" (outra habilidade/forma/poder) | "tecnica" (técnica elemental) | "arma" | "pacto", "nome":"nome exato da origem"}.
- "requisitos" (opcional): o que PRECISA estar valendo para usar, só se o texto disser ("requer o Mangekyo ativo", "só com espada", "apenas desarmado"): lista de {"tipo":"ligado","ref":{"tipo":"poder"|"tecnica","nome":"..."}} (habilidade/forma ligada ou técnica equipada), {"tipo":"armaTipo","valores":["espada"]} (tipos: espada, arco, lança, machado, adaga, cajado, arma de fogo, manopla, foice, chicote, martelo, escudo, arma energética, montaria, foice dupla, lâminas duplas, besta, arremessável, garra, bastão), {"tipo":"desarmado"}, {"tipo":"arma","nome":"nome da arma"}, {"tipo":"pacto","nome":"nome do ser"} ou {"tipo":"contador","nome":"nome do contador da ficha","minimo":1} ("precisa de 3 cargas"). Sem requisito no texto, omita.
- "efeitos": efeitos que valem enquanto a habilidade está LIGADA (ativa): o texto diz "ao usar", "ao ativar", "enquanto ativo".
- "efeitosPassivos": efeitos que valem SEMPRE, SOMENTE se o texto disser isso com todas as letras (seção "Passivas", "passivo", "sempre ativo", "permanente", "sem precisar ativar"). NUNCA coloque aqui um bônus só porque o texto o lista.
- "efeitosIncertos": bônus que o texto lista mas NÃO deixa claro se valem sempre ou só com a habilidade ligada (ex.: uma lista solta "Aumenta a rolagem de ataque em +10"). NA DÚVIDA, use este campo: o jogador decide depois. Mesmo formato dos outros efeitos.
- "subHabilidades": quando o texto tem uma habilidade PRINCIPAL (um título, ex.: "Rinnegan Supremo (Olho esquerdo):") e, abaixo dela, itens com nome próprio que são habilidades DELA (ex.: "- Limbo: ...", "- Izanagi: ..."), crie UM item só para a principal e ponha esses itens aqui, SEM criar itens separados para eles: use a lista [{...}], cada objeto com os campos ${CAMPOS_HABILIDADE_PROMPT}, e ainda "custoPorTurno", "efeitos", "efeitosPassivos", "efeitosIncertos", "multiplicadores", "gatilhos" e "naoAplicado" (mesmas regras dos campos acima; os efeitos numéricos só se forem enquanto a habilidade está ligada ou sempre). Observações soltas da principal (ex.: "x800 em todo dano") ficam na principal, em "naoAplicado". Textos de prints seguidos sobre a mesma habilidade principal são UM item só. Sem sub-habilidades, use [].
  Cada efeito: {"nome": "...", "atributo": "...", "propriedade": "...", "valor": 0}. "valor" é SEMPRE um número puro, EXCETO no atributo "dano_dados" (bônus de DADO no dano, ex.: "+20d6 de dano"): {"atributo":"dano_dados","propriedade":"base","valor":"20d6"} (texto NdM; aceita "quando"). Multiplicadores (x3 no dano) NÃO são dano_dados.
- "aplicaEstados": estados que a habilidade causa em quem ela atinge: [{"id": "...", "stacks": 1, "duracao": 2}]. Ids válidos: ${ESTADOS.map(e => e.id).join(', ')}. "duracao": SÓ se o texto disser por quantos turnos o estado dura ("imobilizado por 1 turno" = 1; "congela por 4 turnos" = 4; "por 1d12+1 turnos" = "1d12+1"): número de 1 a 99 OU dado "NdM" / "NdM+K". Sem prazo no texto, omita (o estado fica até ser removido). "teste" (só se o texto der ao alvo um teste para resistir): {"atributo":"<teste do alvo>","cd":N} ou, se for um contra o outro ("resistido por"), {"atributo":"<teste do alvo>","contra":"<teste de quem golpeia>"}; testes: ${IDS_DE_TESTE.join(', ')}. Só estados dos ids válidos; qualquer outro efeito vai para as notas.
- "usosMax" e "usosPor": se o texto limita os usos ("1 vez por cena", "3 usos por descanso"), coloque o número em "usosMax" e "cena" ou "descanso" em "usosPor". Sem limite, omita os dois.
- "custoPorTurno": se o texto cobra energia A CADA TURNO enquanto a habilidade está ligada ("5% de chakra por turno", "12 de mana por turno", "5 de aura por turno"): {"modo":"fixo" (número) ou "percMax" (% do máximo da energia),"valor":N,"energia":"mana" | "aura" | "chakra" | "corpo"}. Se cobra MAIS DE UMA energia por turno (ex.: "10% de corpo e 10% de aura por turno"), use uma LISTA com um objeto por energia. Sem custo por turno, omita.
- "cobrarAoAtivar": true SÓ se o texto diz que o custo também é pago AO ATIVAR/ligar a habilidade (além de por turno). Só junto com custoPorTurno; senão omita.
- "indesviavel": true / "imbloqueavel": true: SÓ se o texto disser que o golpe não pode ser esquivado / bloqueado. Sem isso, omita.
- "danoVerdadeiro": true SÓ se o texto disser que o dano é verdadeiro, ignora resistências, imunidades ou reduções ("dano verdadeiro", "ignora resistências e imunidades"). Sem isso, omita.
- "escudoAoLigar": se o poder cria uma barreira, escudo ou vida temporária ao ser ligado ("cria um domo com 1600 de vida", "ganha 100 de vida temporária"): {"nome":"nome da barreira","valor":N (mesma escala do dano),"tipo":"escudo" (barreira que absorve dano) ou "vidaTemporaria"}. Só para escudo fixo e simples; condições (a cada 50 de vida perdida) vão para "naoAplicado".
- "recargaTurnos": se o texto manda esperar turnos para usar de novo ("1 vez a cada 2 turnos", "espere 3 turnos para usar de novo", "reutilizável após 3 turnos"), o número inteiro de turnos (1 a 99) ou o dado em texto ("espera 1d4+1 turnos" = "1d4+1"). Sem recarga, omita.
- "reutilizacao": se o texto manda repetir o golpe sem pagar o custo de novo: por número de alvos atingidos ("reusa 5 vezes se acertar 1 alvo, 3 se acertar 2") = {"porAlvos":{"1":5,"2":3}}; por chance ("50% de chance a cada reuso, até 3 vezes, com +50d4") = {"chance":50,"max":3,"extra":"50d4"} ("extra" opcional, formato NdM). Máx. 20 reusos; use só um dos dois modos. Reuso aleatório sem regra clara ("1d6+2 reusos") NÃO entra: vai para "naoAplicado". Sem reuso, omita.
- "auraTurno" (opcional): área que ACOMPANHA o personagem enquanto a habilidade está ligada e age em quem começa o turno dentro ("aura: 7d10 por turno", "o inimigo dentro perde 10% de mana por turno para mim"): {"raio":casas (1,5 m = 1 casa),"alvos":"inimigos" | "aliados" | "todos","dano":{"valor":"7d10+20","elemento":""},"estados":[mesmo formato de aplicaEstados],"dreno":{"energia":"mana" | "aura" | "chakra" | "corpo","pct":10,"roubar":true}}. Sem área no texto, use raio 1. Se a área fica PARADA no lugar (bolha de trevas, rastro no chão, campo molhado, objeto largado que explode): some "fixa":true, "onde":"eu" | "alvo", "turnos":"1d4+1" (rodadas que dura; omita se até desligar), "aoAbrir":true (também age ao abrir) ou "age":"detonar" com "acaoDetonar":"bonus" | "padrao" (só age quando o dono manda explodir). Fixa sem efeito só marca o lugar.
- "tipoInstinto" (opcional): "superior" ou "bestial", só se a habilidade É o Instinto Superior ou o Instinto Bestial.
- "grupoExclusivo" (opcional): nome curto do grupo quando só um dos itens pode ficar ligado por vez ("só um espírito por vez" = "Espíritos"; use o MESMO nome em todos do grupo).
- "testeAtivar" (opcional): rolagem exigida para LIGAR a habilidade ("deve rolar um d20 puro e tirar mais de 5" = {"teste":"puro","cd":6}); "cd" = total mínimo para passar; "teste": "puro" ou um destes: ${IDS_DE_TESTE.join(', ')}. Não use para o teste que o ALVO faz para resistir.
- "bloqueioDepois" (opcional): o que fica bloqueado DEPOIS que a habilidade desliga ("após o fim, não pode usar chakra por 4 turnos" = {"turnos":4,"energias":["chakra"]}; "só habilidades corporais por 2 turnos" = {"turnos":2,"energias":["mana","aura","chakra"],"tecnicas":true}).
- "aoDesligar": se desligar a habilidade causa dano em quem a usava ("ao desativar, sofre 238d6 de dano"): {"dadosQtd":238,"dadosFaces":6,"texto":"opcional"}. Sem isso, omita.
- "aoAcertar": o que acontece com QUEM ACERTOU quando o golpe atinge e causa dano ("recupera 200 de energia por ataque", "cura X% da vida a cada ataque"): [{"tipo":"curarAtacante" ou "energiaAtacante","modo":"fixo" | "percAtual" | "percMax","valor":N,"energia":"mana" | "aura" | "chakra" | "corpo" (só em energiaAtacante e drenarEnergiaAlvo)}]. "fixo" = número na mesma escala do dano; "percMax" = % do máximo; "percAtual" = % do valor atual. No ALVO: {"tipo":"drenarEnergiaAlvo","energia":"mana","modo":"fixo","valor":N} ("corta 100 de energia do alvo") e {"tipo":"debuffAlvo","atributo":"evasiva" | "resistencia" | "acerto","valor":N,"duracao":turnos do alvo (1 a 20),"empilha":true se soma a cada golpe} ("reduz em 3 a CA do inimigo a cada ataque" = valor 3, atributo evasiva, empilha true; use também resistencia se o texto falar da CA em geral). Cura do alvo reduzida: {"tipo":"reduzirCuraAlvo","fator":0.01 a 1 (0.5 = a cura do alvo fica pela metade, 1/3 = 0.33),"duracao":turnos do alvo (1 a 20)} ("deixa a cura do alvo em 1/2 por 1 turno" = fator 0.5, duracao 1). Prolongar os debuffs que o alvo já tem: {"tipo":"estenderDebuffAlvo","valor":turnos (1 a 20)} ("se o alvo tiver um debuff, o efeito dura mais 1 turno" = valor 1). Repetir parte do dano no próximo turno do alvo: {"tipo":"repetirDanoAlvo","valor":% do dano,"apenasCritico":true se for só no crítico} ("no crítico, metade do dano de novo no turno seguinte" = valor 50, apenasCritico). Executar quem sobrar com pouca vida: {"tipo":"executarAlvo","valor":% da Vida máxima} ("mata alvos com 10% de vida ou menos" = valor 10). Outros debuffs vão para "naoAplicado".
- "gatilhos": regras REATIVAS do texto no formato "quando X acontecer, faça Y" (ex.: "se um golpe me levaria a 0, fico com 1 de vida", "ao acertar, ganho 1 carga", "no início do meu turno, curo 5%"). Lista de até ${LIMITE_GATILHOS_POR_FONTE} por habilidade (e por sub-habilidade). Cada gatilho: {"nome":"...","evento":{"tipo":"..."},"condicoes":[],"limite":{"max":1,"por":"cena"},"acoes":[{"tipo":"..."}]}. Use SÓ o vocabulário abaixo; o que não couber vai para "naoAplicado". NÃO escreva "modo", "armado" nem "perguntar": o jogador decide se é automático ou opcional depois. Regra simples de cura/energia ao acertar fica em "aoAcertar", não em gatilhos.
  EVENTO (campo "evento.tipo"): ${EVENTOS_GATILHO.map(e => `${e.id} (${e.rotulo.replace(/^(Quando|No) /, '')})`).join('; ')}.
    Parâmetros do evento: vidaAbaixoDe {"de":%maior,"ate":%menor} (% da Vida máxima, ex.: de 50 e ate 26 = entre 50% e 26%); acertou e atingido aceitam "nivel": "normal", "critico", "fatal" ou "qualquer"; poderLigou e poderDesligou aceitam "poderId" (vazio = a própria habilidade; "qualquer" = qualquer Poder); contadorAtingiu {"contadorId":"nome do contador","op":">=" ou "==","valor":N}; armaTrocada {"armaTipo":"espada"} (ao equipar uma arma; armaTipo vazio = qualquer).
  AÇÃO (campo "tipo" de cada item de "acoes", até ${LIMITE_ACOES_POR_GATILHO} por gatilho): ${ACOES_GATILHO.map(a => a.id).join(', ')}.
    Parâmetros: anularDano {} (SÓ no evento danoQueZeraria); definirVida {"valor":N} ou {"percMax":%}; curar {"modo":"fixo"|"percMax"|"percAtual"|"percDanoDaLuta","valor":N} (percDanoDaLuta = % do dano sofrido na luta, no evento fimDeLuta); escudo {"nome","valor":N,"tipoEscudo":"escudo"|"vidaTemporaria"}; buff {"atributo","valor":N,"duracao":turnos 1 a 20,"modo":"turnos"|"combate"|"permanente"}; limparCondicoes {}; imunidadeTotal {"duracaoTurnos":1 a 10}; mensagem {"texto"}; contador {"id":"nome do contador","op":"somar"|"definir"|"zerar"|"dividir","valor":N,"sorteio":"NdM" opcional}; aplicarEstado {"estado":"<id>","stacks":N,"duracao":turnos 1 a 99 ou dado "NdM+K", só se o texto der prazo}; removerEstado {"estado":"<id>"} (ids de estado: ${ESTADOS.map(e => e.id).join(', ')}); ligarPoder / desligarPoder {"poderId":"nome da habilidade"}; danoEmSi {"modo":"fixo"|"percMax"|"percAtual","valor":N}; restaurarEnergia {"energia":"mana"|"aura"|"chakra"|"corpo"|"todas","modo":"fixo"|"percMax"|"percDanoRecebido","valor":N} (recupera energia; "absorve raio como energia" = evento atingido, condição "golpe_recebido:raio" e percDanoRecebido); perderAcoes {"acao":"padrao"|"bonus"|"reacao"|"todas","valor":N} (perde Ações do turno; "o dado decide quantas ações perde" = turnoInicio + rolarTabela com perderAcoes nas faixas); danoNoAtacante {"modo":"percDanoRecebido"|"fixo","valor":N} (devolve dano a quem atacou); estadoNoAtacante {"estado":"<id>","stacks":N,"duracao":turnos} e debuffNoAtacante {"atributo":"evasiva"|"resistencia"|"acerto"|"cd","valor":N,"duracao":turnos dele} (em quem me atacou, no evento atingido ou inimigoErrou: "aparar deixa o inimigo com -5 de CA" = inimigoErrou + debuffNoAtacante; "só na falha crítica do inimigo" = evento {"tipo":"inimigoErrou","nivel":"falha_critica"}); ganhoPermanente {"unidade":"percentual","modo":"somar"|"multiplicar","valor":P} (ganho permanente de Poder em PORCENTAGEM: "+2% de Poder" = valor 2; "somar" = soma linear ao bônus, "multiplicar" = cada ganho multiplica o Poder atual por 1+P/100; se o texto não disser, use "somar"; "duracaoGanho":"combate" quando o texto disser "durante o combate", "até o fim da luta" ou "temporário" (o ganho zera no fim da luta), senão omita (permanente; também vale "duracaoGanho":"permanente"); SEMPRE envie "unidade":"percentual" junto de "modo"; sem "modo" nem "unidade" o valor é bruto, formato antigo, evite) OU {"unidade":"percentual","modo":"somar"|"multiplicar","deContador":{"id":"nome do contador","fator":P,"zerar":true|false}} (P% por ponto do contador: ganho = valor atual do contador x fator; "zerar" zera o contador depois); rolarTabela {"dado":"1d6","resultados":[{"ate":3,"texto":"...","acoes":[...]}]} (até ${LIMITE_LINHAS_TABELA} faixas, "ate" estritamente crescente, sem rolarTabela dentro de rolarTabela); pedirEscolha {"pergunta":"...","opcoes":[{"texto":"...","acoes":[...]}]} (de 2 a ${LIMITE_OPCOES_ESCOLHA} opções; o jogador escolhe uma na hora; sem rolarTabela/pedirEscolha dentro das opções); oferecerFollowUp {"followUpId":"nome do Follow Up","custoReducaoPct":0 a 100 (opcional; 100 = sem custo),"naoGeraOutro":true (opcional)} (ataque extra "FUA"/"Follow Up" OFERECIDO ao jogador: ele aceita ou recusa e rola o golpe; só use se o texto diz que um golpe extra é disparado por um evento. "No máximo N por round" = limite {"max":N,"por":"turno"}).
  "condicoes" (opcional, lista de textos): "vida_maior_que:N", "vida_menor_que:N" (N na escala da Vida exibida), "em_combate", "empunhando_arma", "alvo_com_estado:<id>", "eu_com_estado:<id>" (o próprio portador com o estado), "alvo_vida_abaixo:<%>", "alvo_com_debuff" (alvo com algum estado negativo), "combos_finalizados:<N>" (o portador finalizou ao menos N Combos), "primeiro_ataque_do_turno", "golpe_recebido:<elemento ou dano:tipo>" (só nos eventos atingido e danoQueZeraria: o golpe que me atingiu era desse elemento ou Tipo de Dano, ex.: "golpe_recebido:raio", "golpe_recebido:dano:energetico").
  "limite" (opcional): {"max":N,"por":"turno" | "cena" | "descanso"}. O período "luta" NÃO existe: "1 vez por combate/luta/batalha" = "cena". Sem limite no texto, omita.
  Contador e Poder referenciados são os que o jogador já tem na ficha: escreva o NOME deles; se o texto citar um que você não conhece, deixe o gatilho em "naoAplicado".
  Regra que não cabe no vocabulário (outros eventos, ações ou parâmetros): NÃO invente, vai para "naoAplicado".
- "notasIA": regras que NÃO cabem nos campos acima (condições, usos por cena, testes, requisitos), em frases curtas, uma por linha.
- "naoAplicado": lista de frases curtas com tudo que o texto diz e que você NÃO conseguiu colocar em nenhum campo.

ATRIBUTOS VÁLIDOS de um efeito (use exatamente estes nomes): ${ATRIBUTOS_EFEITO.join(', ')}
PROPRIEDADE: use "base" (soma fixa) na grande maioria. Outras: reducaocusto, regeneracao (em % do máximo por turno), elemento_inato.
- "Reduz o custo das habilidades <Yin / de um elemento / de uma categoria> em N%": {"atributo":"todas_energias" (ou a energia: mana, aura, chakra, corpo),"propriedade":"reducaocusto","valor":N,"escopo":"pol:yin" | "pol:yang" | "<elemento>" | "<categoria>"} (1/4 = 25, metade = 50, custo zero = 100). Sem "escopo" = todas as técnicas daquela energia.
- Escopo combinado (Redução de Dano e de Custo): "só dos Primordiais Yin" = "escopo":"cat:elementos-primordiais&pol:yin" (categoria & polaridade).
- "Vantagem que não pode ser negada" (em ataques/testes): {"atributo":"vantagem_garantida","propriedade":"base","valor":1,"escopo":"ataque" | "teste" | "teste:<perícia ou atributo>"}.
- Cura: todo aumento de cura é % direta na cura. "Cura +P%": {"atributo":"vida","propriedade":"cura_percentual","valor":P}; "cura aumentada em Nx" = (N-1)x100 (x4 = 300; x32 = 3100); "cura pela metade" = -50.
- "Movimentação +N km" (viagem): {"atributo":"movimento_km","propriedade":"base","valor":N}.
- Expansão de Domínio: "inimigos dentro fazem testes de resistência com desvantagem dupla": {"atributo":"desvantagem_resistencia_inimigos","propriedade":"base","valor":2} em "efeitos".
- "Os efeitos/multiplicadores das outras técnicas X aumentam em Nx": {"atributo":"amplificar","propriedade":"base","valor":N,"escopo":"pasta:<pasta>" | "poder:<nome>" | "nome:<começo do nome>"} (só o ganho de status: atributo "amplificar_status").

COMO TRADUZIR
- "+N de CA" ou "+N na CA": {"atributo":"ca","propriedade":"base","valor":N} (sobe a Evasiva e a Resistência juntas; "evasiva" ou "resistencia" só se o texto falar de uma delas).
- "+N de Acerto" ou "+N na rolagem de ataque": {"atributo":"acerto","propriedade":"base","valor":N}.
- "+N em Força/Destreza/Inteligência...": {"atributo":"forca" (ou destreza, inteligencia...),"propriedade":"base","valor":N}.
- "reduz o dano em X%": {"atributo":"reducao_dano","propriedade":"base","valor":X}. "Nega/reduz N de todo dano" (valor fixo, por golpe): {"atributo":"reducao_dano_fixa","propriedade":"base","valor":N}.
- "Imune a <elemento ou categoria>" / "resistente a <elemento>" enquanto a técnica vale: {"atributo":"reducao_dano","propriedade":"base","valor":100,"escopo":"<alvo>"} (100 = imune, 50 = resistente; -100 = vulnerável). "escopo" = o elemento ("fogo", "gelo", "fisico"), a categoria inteira (${CATEGORIAS_ALVO.map(c => `"${c.id}"`).join(', ')}) ou um tipo de dano ("dano:cortante"). Sem "escopo" = todo dano. Vale também em reducao_dano_fixa.
- Reação que reduz o dano de um ataque que acertou você em X% (ex.: "pela metade" = 50): {"atributo":"reacao_acertou","propriedade":"reduzir_dano","valor":X}.
- "Evasão" (em ataques de ÁREA, sofre só metade se for atingido e nada se esquivar): {"atributo":"evasao","propriedade":"base","valor":50}.
- "Conforme recebe o mesmo tipo de ataque, se adapta / fica mais resistente a ele" (durante a luta): {"atributo":"adaptacao_tipo","propriedade":"base","valor":<% de resistência por golpe; sem número no texto use 10>} e, se o texto disser até onde chega, {"atributo":"adaptacao_tipo_teto","propriedade":"base","valor":<% máxima; 100 = imune>} (sem ele, 50).
- "Desorientação" / faz o ataque atingir outra criatura ao lado (Reação): {"atributo":"reacao_sempre","propriedade":"redirecionar","valor":<alcance em quadrados de 1,5 m; padrão 1>}.
- Dano maior só em certos golpes ("técnicas de Aura causam +50%", "o dobro no corpo a corpo"): {"atributo":"poder_do_golpe","propriedade":"base","valor":<% a mais no Poder do golpe; dobro = 100>,"quando":"golpe_energia:aura" ou "golpe_corpo_a_corpo"}.
- Expertise/proficiência numa perícia ou em todas de um atributo: {"atributo":"expertise","propriedade":"base","valor":2 (expertise) ou 1 (proficiente),"escopo":"teste:<perícia ou atributo, ex.: furtividade, destreza>"}.
- "Outros têm desvantagem para me detectar": {"atributo":"dificil_de_detectar","propriedade":"base","valor":1}. Esconder uma energia ("oculta sua Aura"): "esconder_mana", "esconder_aura", "esconder_chakra" ou "esconder_corpo", valor 1. Enxergar energia escondida (Gyo): "ver_energia_escondida", valor 1.
- "Teste de Destreza para desviar de projéteis": {"atributo":"desviar_projetil","propriedade":"base","valor":<dificuldade; sem número no texto use 15>}. "Não sofre ataques furtivos": {"atributo":"imune_sneak","propriedade":"base","valor":1}. "Pode usar outra arma sem quebrar o contrato com a arma espiritual": {"atributo":"ignora_contrato","propriedade":"base","valor":1}.
- "Converte os elementos recebidos em <elemento>": {"atributo":"converter_elemento","propriedade":"base","valor":1,"escopo":"<elemento de destino>"}. "Domínio de <elemento> +N enquanto ativa": {"atributo":"dominio_elemental","propriedade":"base","valor":N,"escopo":"<elemento>"} (N em níveis, de 1 a 10; se o texto der %, 10% = 1). "Envolve o corpo em <elemento>": {"atributo":"elemento_no_corpo","propriedade":"base","valor":1,"escopo":"<elemento>"} (valor 2 se for a versão Verdadeira). "Ao usar uma habilidade elemental, imbui parte do dano na arma": {"atributo":"imbuir_arma","propriedade":"base","valor":<% dos dados; sem número no texto use 50>} e, se durar turnos, {"atributo":"imbuir_arma_turnos","propriedade":"base","valor":N}.
- "Quem repetir o mesmo ataque contra mim tem desvantagem": {"atributo":"golpe_repetido","propriedade":"base","valor":1}.
- Contra-ataque que CANCELA o golpe inimigo se acertar (ataca antes do golpe): {"atributo":"reacao_sempre","propriedade":"contra_cancelar","valor":0} se gasta a Reação; se vale "a cada golpe inimigo" ou não gasta Reação, "propriedade":"contra_cancelar_livre".
- Recuperar com descanso curto: {"atributo":"descanso_curto","propriedade":"base","valor":<% do máximo que volta; padrão 25>}. Converter uma energia em outra: {"atributo":"converter_energia","propriedade":"base","valor":<% que chega; sem perda = 100>}.
- Usar a ação Ajudar como Ação Bônus (ex.: Mestre em Táticas): {"atributo":"ajudar_bonus","propriedade":"base","valor":<alcance em quadrados; 9 m = 6; padrão 1>}.
- "+N ações/ações bônus/reações por turno": atributo acao_padrao, acao_bonus ou acao_reacao, propriedade "base".
- "+N na Iniciativa": {"atributo":"iniciativa","propriedade":"base","valor":N}.
- "imune a <condição>" / "não pode ficar <condição>": {"atributo":"imune_estado","propriedade":"base","valor":1,"escopo":"<id do estado>"} (ids: ${ESTADOS.map(e => e.id).join(', ')}; "escopo":"todos" = imune a todas as condições). Condição que não existe nessa lista vai para "naoAplicado". "Vantagem para resistir a <condição>": o mesmo, com "atributo":"resiste_estado".
- "Não pode ser surpreendido" (imunidade ao estado Surpreso): {"atributo":"imune_surpresa","propriedade":"base","valor":1}.
- "Sente quem está escondido ou invisível a N metros" / "sentido cego" / "território que sente presenças": {"atributo":"sentir_presenca","propriedade":"base","valor":casas (1,5 m = 1 casa)}.
- "Percebe sem enxergar" / "luta de olhos vendados" / "sente a presença ao redor" (vale quando o personagem está Cego): {"atributo":"perceber_sem_visao","propriedade":"base","valor":2} se dá para saber QUEM é cada um; "valor":1 se só dá para saber onde há alguém.
- "vantagem nas jogadas de ataque": {"atributo":"vantagem","propriedade":"base","valor":1,"escopo":"ataque"}. "vantagem em testes de Percepção": {"atributo":"vantagem","propriedade":"base","valor":1,"escopo":"teste:percepcao"} (escopo: "teste" = todos os testes; "teste:<perícia ou atributo>" = um só, ex.: intuicao, percepcao, procurar, furtividade, acrobacia, atletismo, trapacear, diplomacia, sentir_motiv, forca, destreza; "tudo" = ataques e testes). "desvantagem": mesmo formato com atributo "desvantagem".
- "trate um resultado de 7 ou menos no d20 como 8" (em testes de Intuição): {"atributo":"piso_d20","propriedade":"base","valor":8,"escopo":"teste:intuicao"}.
- Crítico: "Crítico a partir de 14": {"atributo":"margem_critico","propriedade":"base","valor":14}. "Crítico FATAL a partir de 19": {"atributo":"margem_critico_fatal","propriedade":"base","valor":19}. Crítico e Crítico Fatal são DIFERENTES: não troque um pelo outro. "Todo acerto contra um alvo surpreso é crítico": {"atributo":"critico_automatico","propriedade":"base","valor":1,"quando":"alvo_com_estado:surpreso"} (use "critico_fatal_automatico" se o texto disser Crítico Fatal).
- "Impõe desvantagem a quem o ataca" / "dupla desvantagem para acertá-lo": {"atributo":"desvantagem_atacante","propriedade":"base","valor":1} (valor 2 para dupla desvantagem): o efeito fica em QUEM é atacado. Só quando atacado de surpresa: o mesmo efeito com "quando":"ataque_surpresa".
- "Instinto Superior" (o corpo desvia sozinho; quem o ataca tem desvantagem): {"atributo":"instinto_superior","propriedade":"base","valor":1}. NÃO some com desvantagem_atacante para a mesma frase. "Consegue pegar desprevenido até quem tem Instinto Superior": {"atributo":"engana_instinto","propriedade":"base","valor":1}. Forma que transforma os nervos em raio e liga o corpo do inimigo (com Instinto Superior): {"atributo":"sistema_nervoso","propriedade":"base","valor":1 a 3}; sem limite por rodada e com vários inimigos: "sistema_nervoso_livre" valor 1. Criatura sem nervos: "sem_nervos" valor 1. O Instinto age mesmo Incapacitado (só se o texto disser): {"atributo":"instinto_incapacitado","propriedade":"base","valor":1}. Concentrar-se para perceber ilusões como Ação Bônus / Ação Livre: {"atributo":"concentrar_bonus" ou "concentrar_livre","propriedade":"base","valor":1}.
- "Crítico +1 de multiplicador" / "Crítico Fatal +3 de multiplicador": {"atributo":"mult_critico","propriedade":"base","valor":1} e {"atributo":"mult_critico_fatal","propriedade":"base","valor":3} (SOMAM ao x2 do Crítico e ao x4 do Fatal; não confunda com margem_critico, que muda o d20 do crítico).
- "Sempre acerta" / "ataque certeiro" / "acerto garantido": {"atributo":"acerto_automatico","propriedade":"base","valor":1}.
- CONDIÇÃO ("quando", opcional): só use se o texto condicionar o efeito. Valores: "em_combate", "empunhando_arma" ou "empunhando_arma:<tipo, ex.: espada>", "alvo_com_estado:<id do estado>", "alvo_vida_abaixo:<%>", "alvo_com_debuff", "combos_finalizados:<N>", "primeiro_ataque_do_turno", "ataque_com_vantagem" (só em golpe rolado com vantagem), "sneak_attack" (Sneak Attack/Ataque Furtivo, ex.: "+6d8 em todo ataque com vantagem" = dano_dados "6d8" com "quando":"sneak_attack"), "alvo_nao_agiu" (alvo que ainda não teve turno/não participou do combate, ex.: Assassinar), "golpe_energia:<mana|aura|chakra|corpo>" (golpe que gasta essa energia), "golpe_corpo_a_corpo", "golpe_a_distancia". Sem condição, não escreva o campo. O "quando" SÓ pode ser usado nestes atributos: ${ATRIBUTOS_COM_QUANDO.join(', ')}. Para qualquer outro atributo (forca, dano, vida...), NÃO escreva "quando": o efeito condicional vai para "naoAplicado". EXCEÇÃO: em MULTIPLICADORES o "quando" só aceita "em_combate" e "empunhando_arma" (ou "empunhando_arma:<tipo>"); multiplicador que depende do alvo (alvo_com_estado, alvo_vida_abaixo) NÃO leva "quando": vai para "naoAplicado".
MULTIPLICADORES (xN no dano, xN em status, xN em poder direto, "dobra", "triplica"...): NÃO os coloque em "efeitos". Use "multiplicadores": [{"nome":"...","atributo":"poder_direto" (dano e poder também valem poder_direto; ou o atributo, ex.: forca; "dano Geral" = atributo poder_direto com tipo geral: Geral/Base/Forma/Absoluto/Único são o TIPO, nunca o atributo),"valor":N (x800 = 800),"tipo":"base" | "geral" | "formas" | "absoluto" | "unico" (SÓ se o texto disser, ex.: "dano Geral" = geral; senão "")}]. O jogador decide depois se vale sempre ou só ao ativar e confirma o tipo.
Se não existir um atributo exato para o que o texto pede, NÃO invente: coloque em "naoAplicado" e em "notasIA".

TEXTO:
${String(texto || '').trim()}

RETORNE SOMENTE UM JSON PURO, sem explicações:
{
  "poderes": [{ "nome": "X", "descricao": "Y", "categoria": "${padrao}", "danoQtd": 0, "danoFaces": 0, "custoPercentual": 0, "alcance": 0, "area": 0, "tipoAcao": "", "efeitos": [], "efeitosPassivos": [], "efeitosIncertos": [{ "nome": "Pele dura", "atributo": "evasiva", "propriedade": "base", "valor": 5 }], "multiplicadores": [], "gatilhos": [], "subHabilidades": [], "aplicaEstados": [], "notasIA": "", "naoAplicado": [] }]
}`;
}

// Acha o primeiro JSON (objeto ou lista) numa resposta de IA: tira cercas ```json e texto em volta, ignorando chaves dentro de strings.
export function extrairJson(texto, aPartirDe = 0) {
    const s = String(texto || '').replace(/```(?:json|JSON)?/g, ' ');
    const inicio = s.slice(aPartirDe).search(/[{[]/) + aPartirDe;
    if (inicio < aPartirDe) return null;
    const abre = s[inicio];
    const fecha = abre === '{' ? '}' : ']';
    let nivel = 0, emTexto = false, escape = false;
    for (let i = inicio; i < s.length; i++) {
        const c = s[i];
        if (emTexto) {
            if (escape) escape = false;
            else if (c === '\\') escape = true;
            else if (c === '"') emTexto = false;
            continue;
        }
        if (c === '"') emTexto = true;
        else if (c === abre) nivel++;
        else if (c === fecha && --nivel === 0) return s.slice(inicio, i + 1);
    }
    return null;
}

const CHAVES_DE_LISTA = ['poderes', 'habilidades', 'formas', 'itens', 'poder', 'habilidade', 'forma', 'items', 'abilities', 'ataquesElementais', 'ataqueselementais', 'tecnicas', 'tecnicasElementais', 'magias', 'feiticos'];
const ehObjeto = (v) => v && typeof v === 'object' && !Array.isArray(v);

// A IA nem sempre obedece ao formato: aceita a lista na raiz, sob qualquer chave conhecida (ou qualquer lista de objetos), um poder
// solto (objeto com "nome") e um mapa { "Nome": { ... } }. Devolve a lista ou null.
function acharListaDePoderes(dados) {
    if (Array.isArray(dados)) return dados;
    if (!ehObjeto(dados)) return null;
    // Uma chave conhecida vazia não pode vencer outra preenchida ({"poderes":[], "habilidades":[...]}).
    const conhecida = CHAVES_DE_LISTA.find(chave => Array.isArray(dados[chave]) && dados[chave].length > 0);
    if (conhecida) return dados[conhecida];
    if (typeof dados.nome === 'string') return [dados];
    // Só vale lista de objetos COM nome: senão a lista de efeitos de um poder solto (sem "nome") seria tomada por poderes.
    const listaQualquer = Object.values(dados).find(v => Array.isArray(v) && v.some(o => ehObjeto(o) && typeof o.nome === 'string'));
    if (listaQualquer) return listaQualquer;
    const mapa = Object.values(dados).filter(v => ehObjeto(v) && typeof v.nome === 'string');
    return mapa.length ? mapa : null;
}

// Lê a resposta da IA. Devolve { ok: true, itens: [objetos] } ou { ok: false, erro }.
export function lerRespostaDaIA(texto) {
    // A instrução gerada traz exemplos de JSON: se ela for colada no lugar da resposta, o leitor tolerante os tomaria por poderes.
    if (/Atue como extrator/i.test(String(texto || ''))) return { ok: false, erro: 'Você colou a instrução (o prompt) em vez da resposta da IA. Leve a instrução à IA e cole aqui o JSON que ela devolver.' };
    const limpo = String(texto || '').replace(/```(?:json|JSON)?/g, ' ');
    // Varre os blocos de JSON do texto, do primeiro ao último. Texto solto antes da resposta ("veja [1]", "[nota]") não pode
    // esconder a resposta de verdade: um bloco que não parseia é tentado de novo um caractere adiante; um bloco que parseia mas
    // não rende itens é PULADO (nunca se entra nele, senão a lista de efeitos de um poder viraria "poderes").
    let pos = 0;
    let acheiBloco = false;
    let primeiroLido;
    let listaVazia = false;
    for (;;) {
        const bruto = extrairJson(limpo, pos);
        if (!bruto) break;
        acheiBloco = true;
        const inicio = limpo.indexOf(bruto, pos);
        let dados;
        try { dados = JSON.parse(bruto); } catch (e) { pos = inicio + 1; continue; }
        if (primeiroLido === undefined) primeiroLido = dados;
        const lista = acharListaDePoderes(dados);
        if (Array.isArray(lista)) {
            const itens = lista.filter(ehObjeto);
            if (itens.length) return { ok: true, itens };
            listaVazia = true;
        }
        pos = inicio + bruto.length;
    }
    if (!acheiBloco) return { ok: false, erro: 'Não achei um JSON na resposta. Cole a resposta completa da IA.' };
    if (primeiroLido === undefined) return { ok: false, erro: 'O JSON está incompleto ou com erro. Peça à IA para devolver de novo, só o JSON.' };
    if (listaVazia) return { ok: false, erro: 'A lista "poderes" veio vazia.' };
    const chaves = ehObjeto(primeiroLido) ? Object.keys(primeiroLido).slice(0, 8).join(', ') : '';
    return { ok: false, erro: `O JSON foi lido, mas não achei nele a lista de habilidades${chaves ? ` (chaves encontradas: ${chaves})` : ''}. Peça à IA para devolver {"poderes": [ ... ]}.` };
}

const num = (v, padrao = 0) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : padrao; };
const minusculo = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const existeNaLista = (lista, v) => lista.some(op => minusculo(op) === minusculo(v));
// Lista de frases sem vazias e sem repetidas (a IA costuma repetir o mesmo item em notasIA e em naoAplicado).
const textoLista = (v) => {
    const vistos = new Set();
    return (Array.isArray(v) ? v : (v ? [v] : [])).map(s => String(s ?? '').trim()).filter(s => {
        const chave = s.toLowerCase();
        if (!s || vistos.has(chave)) return false;
        vistos.add(chave);
        return true;
    });
};
// A IA às vezes devolve a categoria no plural ou fora da lista: aceita o plural e, se não reconhecer, usa a aba aberta.
// Aceita plural e apelidos (core/categoriasPoder.js > idCategoriaPoder). Sem valor ou desconhecida = a aba aberta.
const categoriaDoItem = (v, padrao) => idCategoriaPoder(v) || padrao;
// Categoria de um item da IA: desconhecida = a aba aberta (com aviso); conhecida mas NÃO liberada para o personagem
// (ficha conhecida) = 'habilidade' com aviso, exceto a própria aba aberta, que fica (o Mestre pode liberar depois).
export function escolherCategoriaImportada(valor, padrao, ficha = null) {
    const avisos = [];
    const bruta = String(valor == null ? '' : valor).trim();
    let categoria = idCategoriaPoder(bruta);
    if (!categoria) {
        categoria = idCategoriaPoder(padrao) || 'habilidade';
        if (bruta) avisos.push(`Categoria "${bruta}" não existe no sistema; usei "${categoria}".`);
    }
    if (ficha && !categoriaLiberadaNaFicha(categoria, ficha)) {
        if (categoria === padrao) avisos.push(`Categoria ${categoria} não liberada para este personagem: gravada assim mesmo (o Mestre pode liberar na Ficha, pág. 4 dos Marcados).`);
        else { avisos.push(`Categoria ${categoria} não liberada para este personagem; usei "habilidade".`); categoria = 'habilidade'; }
    }
    return { categoria, avisos };
}
const descreverEfeito = (e) => `${e && e.nome ? `${e.nome}: ` : ''}${e && e.atributo ? e.atributo : '?'} ${e && e.propriedade ? e.propriedade : '?'} ${e && e.valor !== undefined ? e.valor : '?'}`;

// Tira os efeitos que não vamos importar (multiplicadores) ou que não têm valor numérico; o que sair vira texto em `naoAplicado`.
function separarEfeitosImportaveis(lista, naoAplicado) {
    return (Array.isArray(lista) ? lista : []).map(converterEfeitoDeCura).filter((e) => {
        if (!e || typeof e !== 'object') {
            if (typeof e === 'string' && e.trim()) naoAplicado.push(`Efeito em formato inválido não importado (${e.trim()})`);
            return false;
        }
        if (Object.keys(e).length === 0) return false; // {} não diz nada: não polui as notas
        if (!existeNaLista(ATRIBUTOS_EFEITO, e.atributo) || !existeNaLista(PROPRIEDADES_EFEITO, e.propriedade)) {
            naoAplicado.push(`Efeito que o sistema ainda não tem, não importado (${descreverEfeito(e)})`);
            return false;
        }
        if (PROPRIEDADES_NAO_IMPORTADAS.includes(minusculo(e.propriedade))) {
            naoAplicado.push(`Multiplicador não importado (${descreverEfeito(e)})`);
            return false;
        }
        const condicao = String(e.quando ?? '').trim();
        if (condicao && minusculo(condicao) !== 'sempre' && !ATRIBUTOS_COM_QUANDO.includes(minusculo(e.atributo))) {
            naoAplicado.push(`Efeito condicional que o sistema ainda não suporta nesse atributo, não importado (${descreverEfeito(e)}; quando: ${condicao})`);
            return false;
        }
        if (ATRIBUTOS_NAO_IMPORTADOS.includes(minusculo(e.atributo))) {
            naoAplicado.push(`Efeito em dano não importado (${descreverEfeito(e)})`);
            return false;
        }
        // 🎲 Dado de dano (core/danoDados.js): o valor é "NdM", não um número; inválido ou com condição inválida não é importado.
        if (minusculo(e.atributo) === ATRIBUTO_DANO_DADOS) {
            if (!normalizarValorDanoDados(dadoDoEfeito(e))) {
                naoAplicado.push(`Dado de dano inválido, não importado (${descreverEfeito(e)}); use NdM, ex.: 20d6`);
                return false;
            }
            if (condicao && minusculo(condicao) !== 'sempre' && normalizarQuando(condicao) === null) {
                naoAplicado.push(`Dado de dano com condição inválida, não importado (${descreverEfeito(e)}; quando: ${condicao})`);
                return false;
            }
            return true;
        }
        if (!Number.isFinite(parseFloat(String(e.valor ?? '').replace(',', '.')))) {
            naoAplicado.push(`Efeito sem valor numérico não importado (${descreverEfeito(e)})`);
            return false;
        }
        return true;
    }).map(e => (minusculo(e.atributo) === ATRIBUTO_DANO_DADOS
        ? { ...e, propriedade: 'base', valor: normalizarValorDanoDados(dadoDoEfeito(e)), ...(e.quando && minusculo(e.quando) !== 'sempre' ? { quando: normalizarQuando(e.quando) } : {}) }
        : { ...e, valor: num(e.valor) }));
}

// Tipos de multiplicador do sistema (propriedade do efeito) que o jogador escolhe na prévia.
export const TIPOS_MULTIPLICADOR = [
    { id: 'mbase', rotulo: 'Base' },
    { id: 'mgeral', rotulo: 'Geral' },
    { id: 'mformas', rotulo: 'Forma' },
    { id: 'mabs', rotulo: 'Absoluto' },
    { id: 'munico', rotulo: 'Único' },
];
const TIPO_POR_NOME = { base: 'mbase', mbase: 'mbase', geral: 'mgeral', mgeral: 'mgeral', forma: 'mformas', formas: 'mformas', mformas: 'mformas', absoluto: 'mabs', abs: 'mabs', mabs: 'mabs', unico: 'munico', munico: 'munico' };
// 'geral' aqui é o TIPO ("dano Geral"), não o atributo "geral" (que multiplicaria todos os status): vira Poder Direto.
const ATRIBUTO_COMO_PODER_DIRETO = ['dano', 'poder', 'poder_direto', 'poder direto', 'poderdireto', 'geral'];
const ehMultiplicador = (e) => !!e && typeof e === 'object' && PROPRIEDADES_NAO_IMPORTADAS.includes(minusculo(e.propriedade));
const semMultiplicadores = (lista) => (Array.isArray(lista) ? lista : []).filter(e => !ehMultiplicador(e));
export const ehTipoMultiplicador = (v) => TIPOS_MULTIPLICADOR.some(t => t.id === v);

// Multiplicador da IA -> item pendente da prévia { nome, atributo, propriedade: tipo ou '', valor, destino, multiplicador: true }.
// 'dano' e 'poder' viram Poder Direto (o multiplicador de dano das fichas antigas virou aumento do Poder Calculado).
function prepararMultiplicador(bruto, destinoInicial, naoAplicado) {
    if (!bruto || typeof bruto !== 'object') return null;
    const valor = parseFloat(String(bruto.valor ?? '').replace(',', '.'));
    const atributoBruto = minusculo(bruto.atributo) || 'poder_direto';
    const atributo = ATRIBUTO_COMO_PODER_DIRETO.includes(atributoBruto) ? 'poder_direto' : (ATRIBUTOS_EFEITO.find(a => minusculo(a) === atributoBruto) || '');
    if (!Number.isFinite(valor) || valor <= 0 || !atributo) {
        naoAplicado.push(`Multiplicador não importado (${bruto.nome ? `${bruto.nome}: ` : ''}${bruto.atributo || '?'} x${bruto.valor ?? '?'})`);
        return null;
    }
    // Sem tipo explícito, "geral" no atributo ("dano Geral") indica o tipo Geral.
    const tipo = TIPO_POR_NOME[minusculo(bruto.tipo ?? bruto.propriedade)] || (atributoBruto === 'geral' ? 'mgeral' : '');
    // Condição ("quando"): o multiplicador só aceita em_combate e empunhando_arma[:tipo]; qualquer outra (alvo, inválida) não é importada.
    const quandoBruto = String(bruto.quando ?? '').trim();
    const quando = quandoBruto ? normalizarQuandoMultiplicador(quandoBruto) : '';
    if (quando === null) {
        naoAplicado.push(`Multiplicador condicional que o sistema não suporta, não importado (${bruto.nome ? `${bruto.nome}: ` : ''}${bruto.atributo || '?'} x${bruto.valor ?? '?'}; quando: ${quandoBruto}). Multiplicador só aceita em_combate e empunhando_arma.`);
        return null;
    }
    return { nome: String(bruto.nome ?? '').trim(), atributo, propriedade: tipo, valor, ...(quando ? { quando } : {}), destino: destinoInicial || '', multiplicador: true };
}

// Todos os multiplicadores de um item da IA (campo "multiplicadores" e efeitos com propriedade de multiplicador).
// Quem veio de "efeitos"/"efeitosPassivos" já traz a ativação que a IA decidiu; os demais esperam o jogador.
function colherMultiplicadores(p, naoAplicado) {
    const lista = [];
    const adiciona = (fonte, destino) => (Array.isArray(fonte) ? fonte : []).forEach(m => {
        if (destino !== undefined && !ehMultiplicador(m)) return;
        const r = prepararMultiplicador(m, destino, naoAplicado);
        if (r) lista.push(r);
    });
    adiciona(p.multiplicadores, undefined);
    adiciona(p.efeitos, 'ativo');
    adiciona(p.efeitosPassivos, 'passivo');
    adiciona(p.efeitosIncertos, '');
    return lista;
}

// Valida UM item vindo da IA e devolve { objeto, avisos, naoAplicado, valido }. `objeto` já está no formato do Grimório (sem id).
export function prepararItemImportado(bruto, categoriaPadrao = 'habilidade', ficha = null) {
    const p = bruto && typeof bruto === 'object' ? bruto : {};
    const naoAplicado = textoLista(p.naoAplicado);
    const categoriaFinal = escolherCategoriaImportada(p.categoria, categoriaPadrao, ficha);
    const faces = num(p.danoFaces ?? p.dadosFaces);
    const dados = {
        ...p,
        categoria: categoriaFinal.categoria,
        dadosQtd: Math.max(0, Math.floor(num(p.danoQtd ?? p.dadosQtd))),
        dadosFaces: faces > 0 ? Math.floor(faces) : undefined,
        custoPercentual: num(p.custoPercentual), custoPercentualMax: num(p.custoPercentualMax), dadoPorCusto: p.dadoPorCusto,
        alcance: num(p.alcance),
        area: num(p.area),
        fadigaPorUso: num(p.fadigaPorUso),
        efeitos: separarEfeitosImportaveis(semMultiplicadores(p.efeitos), naoAplicado),
        efeitosPassivos: separarEfeitosImportaveis(semMultiplicadores(p.efeitosPassivos), naoAplicado),
        gatilhos: undefined, // validados abaixo (lerGatilhosDaIA): normalizarPoder não os vê
    };
    const gatilhosLidos = lerGatilhosDaIA(p.gatilhos);
    naoAplicado.push(...gatilhosLidos.naoAplicado);
    const multiplicadores = colherMultiplicadores(p, naoAplicado);
    if (p.suporte && typeof p.suporte === 'object' && Array.isArray(p.suporte.buffs)) {
        dados.suporte = { ...p.suporte, buffs: separarEfeitosImportaveis(p.suporte.buffs, naoAplicado) };
    }
    const { objeto, avisos, valido } = normalizarPoder(dados);
    // 🌳 Origem, requisitos e como se usa (core/requisitosHabilidade.js, core/usoHabilidade.js): a IA só sabe NOMES; o item é achado pelo nome na ficha.
    const refs = referenciasParaCopia({ nasceDe: p.nasceDe, requisitos: p.requisitos });
    if (refs.nasceDe) objeto.nasceDe = refs.nasceDe; else delete objeto.nasceDe;
    if (refs.requisitos) objeto.requisitos = refs.requisitos; else delete objeto.requisitos;
    delete objeto.requisitosLiberados;
    const usoIA = categoriaFinal.categoria === 'forma' || objeto.expansao || objeto.dominioSimples ? 'ligar' : normalizarUsoHabilidade(p.uso);
    if (usoIA !== 'ligar') { objeto.uso = usoIA; if (usoIA === 'infusao') objeto.tipoAcao = 'bonus'; } else delete objeto.uso;
    avisos.unshift(...categoriaFinal.avisos);
    avisos.push(...gatilhosLidos.avisos);
    // Gatilhos esperam o jogador responder "automático ou opcional?" na prévia: a IA nunca decide o modo.
    if (gatilhosLidos.gatilhos.length) objeto.gatilhos = marcarGatilhosPendentes(gatilhosLidos.gatilhos);
    const custoMaximo = Math.min(100, num(p.custoPercentualMax));
    objeto.custoPercentualMax = custoMaximo > (objeto.custoPercentual || 0) ? custoMaximo : 0;
    objeto.semComoPoder = false;
    // Efeitos sem ativação clara esperam o jogador decidir (Ao ativar x Sempre) na prévia: nada é aplicado antes disso.
    const incertos = [...separarEfeitosImportaveis(semMultiplicadores(p.efeitosIncertos), naoAplicado).map(e => ({ ...e, destino: '' })), ...multiplicadores];
    if (incertos.length) objeto.efeitosIncertos = incertos;
    // Sub-habilidades: Habilidades do próprio Poder e/ou Formas dele (ids das Formas definidos só na hora de gravar).
    const subs = separarSubHabilidades(p.subHabilidades, avisos, naoAplicado);
    if (subs.formas.length) objeto.formas = subs.formas;
    if (subs.habilidades.length) objeto.habilidades = subs.habilidades;
    objeto.naoAplicado = naoAplicado;
    objeto.notasIA = juntarNotas(objeto.notasIA, naoAplicado);
    return { objeto, avisos, naoAplicado, valido };
}

const textoDoCustoPorTurno = (bruto) => lerCustosPorTurno(bruto).custos.map(c => `${c.valor}${c.modo === 'percMax' ? '%' : ''} de ${c.energia}`).join(' e ') || (typeof bruto === 'string' ? bruto : JSON.stringify(bruto)).slice(0, 160);

// Separa as sub-habilidades da IA: as que só têm efeitos numéricos/gatilhos viram Forma (é onde eles funcionam); as sem eles viram
// Habilidade do Poder; as que têm as duas coisas viram as duas, com o mesmo nome (a Forma liga o bônus, a Habilidade é o uso).
function separarSubHabilidades(lista, avisos, naoAplicado) {
    const formas = [];
    const habilidades = [];
    const sobraram = [];
    (Array.isArray(lista) ? lista : []).forEach((bruto) => {
        const s = bruto && typeof bruto === 'object' ? bruto : null;
        if (!s || !String(s.nome || '').trim()) return;
        const temEfeitos = ['efeitos', 'efeitosPassivos', 'efeitosIncertos', 'multiplicadores', 'gatilhos'].some(k => Array.isArray(s[k]) && s[k].length > 0);
        // Sem efeitos numéricos, o custo por turno vai anotado na Habilidade (ela só cobra ao usar).
        const custoTurno = !temEfeitos && temConteudo(s.custoPorTurno) ? `Custo por turno: ${textoDoCustoPorTurno(s.custoPorTurno)}` : '';
        const r = prepararHabilidadeImportada(temEfeitos ? { ...s, naoAplicado: [] } : { ...s, naoAplicado: [...textoLista(s.naoAplicado), ...(custoTurno ? [custoTurno] : [])] });
        const ehHabilidade = !temEfeitos || temDadoDeUso(r.habilidade) || r.perdas.length > 0;
        const cabe = habilidades.length < LIMITE_HABILIDADES;
        if (temEfeitos) {
            // Sem vaga, a Forma fica com os usos e a recarga no texto dela, como antes.
            const forma = prepararSubHabilidade(ehHabilidade && cabe ? { ...s, usosMax: undefined, recargaTurnos: undefined } : s, avisos);
            if (forma) formas.push(forma);
        }
        if (!ehHabilidade || !r.habilidade) return;
        if (!cabe) { sobraram.push(r.habilidade); return; }
        habilidades.push({ ...r.habilidade, id: `${r.habilidade.id}_${habilidades.length}` });
        avisos.push(...r.avisos.map(a => `${r.habilidade.nome}: ${a}`));
        if (custoTurno) avisos.push(`${r.habilidade.nome}: ${custoTurno} não é cobrado numa Habilidade; confira o custo ao usar.`);
    });
    if (sobraram.length) {
        // Os nomes vão primeiro e juntos: as notas têm limite de tamanho e o fim pode ser cortado.
        naoAplicado.unshift(`Habilidades que não couberam (limite de ${LIMITE_HABILIDADES}): ${sobraram.map(h => h.nome).join(', ')}`);
        sobraram.forEach(h => naoAplicado.push(`${h.nome} [${selosDaPrevia(h).join(', ')}]: ${h.descricao}`.slice(0, 300)));
    }
    return { formas, habilidades };
}

// Uma sub-habilidade da IA -> Forma Mística com um Modo ("Padrão") que carrega os efeitos. Ação e usos entram no texto do Modo.
function prepararSubHabilidade(bruto, avisos = []) {
    const s = bruto && typeof bruto === 'object' ? bruto : null;
    const nome = String(s && s.nome ? s.nome : '').trim();
    if (!nome) return null;
    const naoAplicado = textoLista(s.naoAplicado);
    const efeitos = separarEfeitosImportaveis(semMultiplicadores(s.efeitos), naoAplicado);
    const efeitosPassivos = separarEfeitosImportaveis(semMultiplicadores(s.efeitosPassivos), naoAplicado);
    const incertos = [...separarEfeitosImportaveis(semMultiplicadores(s.efeitosIncertos), naoAplicado).map(e => ({ ...e, destino: '' })), ...colherMultiplicadores(s, naoAplicado)];
    const gatilhosLidos = lerGatilhosDaIA(s.gatilhos);
    naoAplicado.push(...gatilhosLidos.naoAplicado);
    avisos.push(...gatilhosLidos.avisos.map(a => `${nome}: ${a}`));
    const detalhes = [];
    const acao = String(s.tipoAcao ?? '').trim();
    if (acao) detalhes.push(`Ação: ${acao}`);
    const usos = Math.floor(num(s.usosMax));
    if (usos > 0) detalhes.push(`Usos: ${usos} por ${minusculo(s.usosPor) === 'cena' ? 'cena' : 'descanso'}`);
    if (normalizarRecargaConfig(s.recargaTurnos)) detalhes.push(`Recarga: ${normalizarRecargaConfig(s.recargaTurnos)} turno(s)`);
    const custosSub = lerCustosPorTurno(s.custoPorTurno).custos;
    if (custosSub.length) detalhes.push(`Custo por turno: ${custosSub.map(c => `${c.valor}${c.modo === 'percMax' ? '%' : ''} de ${c.energia}`).join(' e ')}`);
    // Usos/recarga/custo por turno válidos ficam GRAVADOS na Forma (não se perdem; hoje o jogo só aplica esses campos no Poder principal, então além do
    // texto do Modo avisamos que a Forma não os cobra sozinha).
    const usosValidos = normalizarUsos(s.usosMax, s.usosPor);
    const recargaValida = normalizarRecargaConfig(s.recargaTurnos);
    const custoSalvo = custosSub.length ? custoPorTurnoParaSalvar(s.custoPorTurno) : null;
    if (usosValidos || recargaValida || custoSalvo) naoAplicado.push('Usos, recarga e custo por turno desta sub-habilidade ficam só como descrição/dados da Forma: o limite não é cobrado sozinho.');
    const descricao = String(s.descricao ?? '').trim();
    const notas = juntarNotas('', naoAplicado);
    const texto = [descricao, detalhes.join(' · '), notas].filter(Boolean).join('\n\n');
    return {
        nome, descricao: texto, imagemUrl: '', acumulaFormaBase: true, efeitos: [], efeitosPassivos: [],
        configs: [{ nome: 'Padrão', descricao: '', imagemUrl: '', efeitos, efeitosPassivos, efeitosIncertos: incertos }],
        ...(gatilhosLidos.gatilhos.length ? { gatilhos: marcarGatilhosPendentes(gatilhosLidos.gatilhos) } : {}),
        ...(usosValidos ? { usosMax: usosValidos.max, usosPor: usosValidos.por } : {}),
        ...(recargaValida ? { recargaTurnos: recargaValida } : {}),
        ...(custoSalvo ? { custoPorTurno: custoSalvo } : {}),
        naoAplicado,
    };
}

// Gatilhos importados: [{ onde: 'pai' | índice da forma, indice, gatilho }] (todos, respondidos ou não).
export function listarGatilhosImportados(objeto) {
    const lista = [];
    ((objeto && objeto.gatilhos) || []).forEach((gatilho, indice) => lista.push({ onde: 'pai', indice, gatilho }));
    ((objeto && objeto.formas) || []).forEach((forma, f) => {
        ((forma && forma.gatilhos) || []).forEach((gatilho, indice) => lista.push({ onde: f, indice, gatilho }));
    });
    return lista;
}

// Efeitos à espera de decisão: [{ onde: 'pai' | índice da forma, indice, efeito }]. A prévia usa para perguntar ao jogador.
export function listarEfeitosIncertos(objeto) {
    const lista = [];
    ((objeto && objeto.efeitosIncertos) || []).forEach((efeito, indice) => lista.push({ onde: 'pai', indice, efeito }));
    ((objeto && objeto.formas) || []).forEach((forma, f) => {
        ((forma.configs && forma.configs[0] && forma.configs[0].efeitosIncertos) || []).forEach((efeito, indice) => lista.push({ onde: f, indice, efeito }));
    });
    return lista;
}

// Falta responder: a ativação (Só ao ativar / Sempre) e, nos multiplicadores, também o tipo.
export const faltaResponder = (efeito) => !efeito || (efeito.destino !== 'ativo' && efeito.destino !== 'passivo') || (!!efeito.multiplicador && !ehTipoMultiplicador(efeito.propriedade));
export const faltaResponderGatilho = gatilhoFaltaResponder;
export const contarGatilhosPendentes = (objeto) => listarGatilhosImportados(objeto).filter(i => gatilhoFaltaResponder(i.gatilho)).length;
export const contarPendentes = (objeto) => listarEfeitosIncertos(objeto).filter(i => faltaResponder(i.efeito)).length + contarGatilhosPendentes(objeto);

function alterarIncerto(objeto, onde, indice, alterar) {
    const copia = JSON.parse(JSON.stringify(objeto || {}));
    const lista = onde === 'pai' ? copia.efeitosIncertos : (copia.formas && copia.formas[onde] && copia.formas[onde].configs && copia.formas[onde].configs[0].efeitosIncertos);
    if (lista && lista[indice]) alterar(lista[indice]);
    return copia;
}

// Grava a escolha ('ativo' | 'passivo' | '' para desfazer) de um efeito incerto. Devolve um objeto novo.
export function decidirEfeitoIncerto(objeto, onde, indice, destino) {
    return alterarIncerto(objeto, onde, indice, (e) => { e.destino = destino === 'ativo' || destino === 'passivo' ? destino : ''; });
}

// Escolhe o tipo ('mbase' | 'mgeral' | 'mformas' | 'mabs' | 'munico') de um multiplicador pendente. Devolve um objeto novo.
export function definirTipoMultiplicador(objeto, onde, indice, tipo) {
    return alterarIncerto(objeto, onde, indice, (e) => { if (e.multiplicador) e.propriedade = ehTipoMultiplicador(tipo) ? tipo : ''; });
}

function alterarGatilho(objeto, onde, indice, alterar) {
    const copia = JSON.parse(JSON.stringify(objeto || {}));
    const lista = onde === 'pai' ? copia.gatilhos : (copia.formas && copia.formas[onde] && copia.formas[onde].gatilhos);
    if (lista && lista[indice]) lista[indice] = alterar(lista[indice]);
    return copia;
}

// Grava a resposta de um gatilho ('automatico' | 'opcional' | '' para desfazer). Opcional entra desarmado. Devolve um objeto novo.
export function decidirModoGatilhoImportado(objeto, onde, indice, modo) {
    return alterarGatilho(objeto, onde, indice, g => decidirModoDoGatilho(g, modo));
}

export function decidirTodosOsGatilhos(objeto, modo) {
    let atual = objeto;
    listarGatilhosImportados(objeto).forEach(i => { atual = decidirModoGatilhoImportado(atual, i.onde, i.indice, modo); });
    return atual;
}

// Decide todos os incertos de uma vez ('ativo' | 'passivo').
export function decidirTodosOsIncertos(objeto, destino) {
    let atual = objeto;
    listarEfeitosIncertos(objeto).forEach(i => { atual = decidirEfeitoIncerto(atual, i.onde, i.indice, destino); });
    return atual;
}

// Move os incertos decididos para efeitos / efeitosPassivos. Sem decisão (atalho sem prévia) vale 'ativo': só funciona com o poder ligado, nunca de graça.
// Multiplicador sem tipo escolhido (só no atalho sem prévia) NÃO é aplicado: devolve o texto para a nota.
function resolverIncertos(alvo) {
    const incertos = alvo.efeitosIncertos || [];
    delete alvo.efeitosIncertos;
    const naoAplicados = [];
    incertos.forEach(({ destino, multiplicador, ...bruto }) => {
        const efeito = bruto;
        if (multiplicador) {
            const rotulo = `${efeito.nome ? `${efeito.nome}: ` : ''}${efeito.atributo} x${efeito.valor}`;
            if (!ehTipoMultiplicador(efeito.propriedade)) { naoAplicados.push(`Multiplicador sem tipo escolhido, não aplicado (${rotulo})`); return; }
            // O valor é o próprio fator ("x800" grava 800). No Poder Direto Base/Geral/Forma/Absoluto, abaixo de 1 viraria bônus (core/poder.js).
            if (efeito.atributo === 'poder_direto' && efeito.propriedade !== 'munico' && efeito.valor <= 1) {
                naoAplicados.push(`Multiplicador x${efeito.valor} não muda nada nesse tipo, não aplicado (${rotulo})`);
                return;
            }
        }
        if (destino === 'passivo') alvo.efeitosPassivos = [...(alvo.efeitosPassivos || []), efeito];
        else alvo.efeitos = [...(alvo.efeitos || []), efeito];
    });
    return naoAplicados;
}

// Notas finais do poder: o que a IA escreveu + o que não foi aplicado, para nada se perder.
export function juntarNotas(notas, naoAplicado) {
    const lista = textoLista(naoAplicado);
    const bloco = lista.length ? `Não aplicado automaticamente:\n${lista.map(s => `- ${s}`).join('\n')}` : '';
    // O bloco "não aplicado" é o que mais importa não perder: se faltar espaço, corta-se o texto da IA, não o bloco.
    const espaco = bloco ? Math.max(0, LIMITE_NOTAS - bloco.length - 2) : LIMITE_NOTAS;
    const base = String(notas || '').trim().substring(0, espaco).trim();
    return [base, bloco].filter(Boolean).join('\n\n').substring(0, LIMITE_NOTAS);
}

// Prepara a lista inteira para a prévia: [{ chave, marcado, objeto, avisos, naoAplicado, valido }].
export function prepararImportacao(itens, categoriaPadrao = 'habilidade', chaveInicial = 1, ficha = null) {
    return (Array.isArray(itens) ? itens : []).map((bruto, i) => {
        const r = prepararItemImportado(bruto, categoriaPadrao, ficha);
        return { chave: chaveInicial + i, marcado: r.valido, objeto: r.objeto, avisos: r.avisos, naoAplicado: r.naoAplicado, valido: r.valido };
    });
}

// Troca a categoria de um item da prévia mantendo os campos coerentes (Forma tem fadiga; Habilidade/Poder têm Maestria Requerida).
export function mudarCategoriaImportada(objeto, categoria) {
    if (!objeto || !IDS_CATEGORIA_PODER.includes(categoria)) return objeto;
    const novo = { ...objeto, categoria };
    // Habilidade de Raça: quem tem acesso nunca vem da IA (o Mestre define depois); fora dela os campos de Raça somem.
    if (categoria === 'habilidadeRaca') novo.racasAcesso = []; else { delete novo.racasAcesso; delete novo.racaExcecao; }
    if (categoria === 'forma') {
        delete novo.maestriaRequerida;
        novo.fadigaPorUso = novo.fadigaPorUso ?? 0;
    } else {
        delete novo.fadigaPorUso;
        novo.maestriaRequerida = novo.maestriaRequerida ?? 0;
    }
    return novo;
}

// Resumo de uma linha para a prévia.
export function resumirItemImportado(objeto) {
    return objeto ? resumirProposta('poder', objeto, { extras: false }) : '';
}

// Acesso de Raça dos itens marcados da prévia (core/racas.js): { liberados, bloqueados, paraConfirmar } — cada um { item, mensagem }.
// Sem acesso: jogador é bloqueado; Mestre vai para paraConfirmar (precisa confirmar "conceder como exceção"). racaExcecao que vier da IA é ignorada.
export function separarItensPorAcessoRaca(itens, { cenario, ficha, isMestre } = {}) {
    const saida = { liberados: [], bloqueados: [], paraConfirmar: [] };
    (Array.isArray(itens) ? itens : []).forEach((item) => {
        if (!item || !item.objeto) return;
        if (!ehHabilidadeDeRaca(item.objeto)) { saida.liberados.push({ item, mensagem: '' }); return; }
        // Quem tem acesso nunca vem da IA: o Mestre concede com a Raça cadastrada do alvo (sem raça cadastrada = [] e exige exceção); jogador = [] (bloqueado).
        const poder = { ...item.objeto, racasAcesso: isMestre === true ? racasAcessoPadraoParaFicha(cenario, ficha) : [] }; delete poder.racaExcecao;
        const r = verificarAcessoHabilidadeRaca({ cenario, ficha, poder, isMestre: isMestre === true });
        if (r.permitido) saida.liberados.push({ item, mensagem: '' });
        else if (r.precisaConfirmarExcecao) saida.paraConfirmar.push({ item, mensagem: r.mensagem });
        else saida.bloqueados.push({ item, mensagem: r.mensagem });
    });
    return saida;
}

// Poder pronto para ir para ficha.poderes: cópia profunda (a prévia e a ficha nunca dividem objetos) + id.
export function montarPoderFinal(objeto, id, opcoes = {}) {
    const copia = JSON.parse(JSON.stringify(objeto || {}));
    delete copia.naoAplicado;
    // Marcas do Mestre (bloqueio, manipulação de DNA, percentual mínimo de Raça) nunca vêm do texto da IA.
    delete copia.bloqueio; delete copia.manipulaDNA; delete copia.percentualMinimo;
    // Habilidade de Raça: a exceção nunca vem do texto da IA, só de quem confirmou (opcoes.racaExcecao); racasAcesso vem só de opcoes.racasAcesso (concessão do Mestre), nunca da IA.
    if (ehHabilidadeDeRaca(copia)) { copia.racasAcesso = normalizarRacasAcesso(opcoes.racasAcesso); aplicarExcecaoRaca(copia, opcoes.racaExcecao === true); } else { delete copia.racaExcecao; delete copia.racasAcesso; }
    if (Array.isArray(copia.gatilhos)) copia.gatilhos = copia.gatilhos.map(finalizarGatilho);
    if (!copia.gatilhos || copia.gatilhos.length === 0) delete copia.gatilhos;
    const semTipo = resolverIncertos(copia);
    if (semTipo.length) copia.notasIA = [copia.notasIA, ...semTipo].filter(Boolean).join('\n');
    if (Array.isArray(copia.formas)) {
        // Ids únicos dentro do Poder: a Forma e o seu Modo.
        copia.formas = copia.formas.map((forma, i) => {
            const { naoAplicado, ...resto } = forma;
            if (Array.isArray(resto.gatilhos)) resto.gatilhos = resto.gatilhos.map(finalizarGatilho);
            if (!resto.gatilhos || resto.gatilhos.length === 0) delete resto.gatilhos;
            const formaId = typeof id === 'number' && Number.isFinite(id) ? id * 100 + i * 2 + 1 : `${id}_f${i + 1}`;
            const config = { ...(resto.configs && resto.configs[0] ? resto.configs[0] : {}), id: typeof formaId === 'number' ? formaId + 1 : `${formaId}_m1` };
            const semTipoSub = resolverIncertos(config);
            if (semTipoSub.length) resto.descricao = [resto.descricao, ...semTipoSub].filter(Boolean).join('\n');
            return { ...resto, id: formaId, configs: [config] };
        });
    }
    return { ...copia, id };
}

// Compatibilidade: um item vindo da IA direto para o formato do Grimório (usado antes da prévia existir).
export function montarPoderImportado(p, categoria, id) {
    return montarPoderFinal(prepararItemImportado(p, categoria).objeto, id);
}
