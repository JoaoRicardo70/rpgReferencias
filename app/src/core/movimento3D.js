// ==========================================
// 🏃 MOVIMENTO DOS PERSONAGENS NO 3D — regras puras (só animação).
// Onde o personagem TERMINA é sempre a posição das regras (casa x, y e altitude z em metros). Aqui só se decide COMO ele
// chega lá na tela: a pé, contornando os obstáculos (A* na grade); voando, num arco que passa por cima de tudo no caminho.
// Nada daqui é gravado nem muda o jogo.
// Unidades: casas (a casa (x, y) tem centro em (x+0.5, y+0.5)); altura em casas (metros / escala).
// ==========================================

export const ALTURA_QUE_BLOQUEIA = 0.5; // em casas: obstáculo mais alto que isso (≈0,75 m) se contorna a pé
export const SEGUNDOS_POR_CASA_A_PE = 0.2;
export const SEGUNDOS_POR_CASA_VOANDO = 0.12;
export const DURACAO_MINIMA = 0.35;
export const DURACAO_MAXIMA = 3;
export const DISTANCIA_PARA_TELEPORTE = 45; // mais longe que isso (troca de cena, por ex.) aparece direto, sem animar
export const FOLGA_DE_VOO = 0.8; // em casas: quanto o arco passa acima do obstáculo mais alto do caminho
export const ALTURA_DO_PASSO = 0.12; // em casas: o pulinho de cada passo a pé
export const ALTURA_FLUTUANDO = 0.08; // em casas: o sobe-e-desce de quem está parado no ar

const chave = (x, y) => `${x}_${y}`;
const dentro = (x, y, lado) => x >= 0 && y >= 0 && x < lado && y < lado;

// Mapa "x_y" -> altura (casas) do relevo, a partir dos blocos do 3D (core/relevo3D.js). Escombros não contam.
export function alturasDoRelevo(blocos) {
    const mapa = new Map();
    (blocos || []).forEach((b) => {
        if (!b || b.tipo === 'escombros' || !(b.altura > 0)) return;
        const k = chave(b.x, b.y);
        if (!mapa.has(k) || mapa.get(k) < b.altura) mapa.set(k, b.altura);
    });
    return mapa;
}

// Casas que não dá para atravessar a pé (obstáculos altos).
export function casasBloqueadas(alturas, limite = ALTURA_QUE_BLOQUEIA) {
    const bloqueadas = new Set();
    (alturas || new Map()).forEach((h, k) => { if (h > limite) bloqueadas.add(k); });
    return bloqueadas;
}

// Caminho a pé de `de` até `para` ({x, y} inteiros), em 8 direções, sem cortar quina de obstáculo. Lista de casas, com
// início e fim. A casa de partida e a de chegada sempre valem (o personagem pode estar "dentro" de um obstáculo, como no 2D).
// Sem caminho possível: linha reta [de, para].
export function caminhoTerrestre(de, para, bloqueadas, mapSize) {
    const lado = Number(mapSize) > 0 ? Number(mapSize) : 0;
    const ok = (p) => p && Number.isInteger(p.x) && Number.isInteger(p.y);
    if (!ok(de) || !ok(para)) return [];
    if (de.x === para.x && de.y === para.y) return [{ x: de.x, y: de.y }];
    const reto = [{ x: de.x, y: de.y }, { x: para.x, y: para.y }];
    if (!dentro(de.x, de.y, lado) || !dentro(para.x, para.y, lado)) return reto;
    const bloq = bloqueadas || new Set();
    const livre = (x, y) => dentro(x, y, lado) && (!bloq.has(chave(x, y)) || (x === para.x && y === para.y));
    const h = (x, y) => { const dx = Math.abs(x - para.x); const dy = Math.abs(y - para.y); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };

    const custo = new Map([[chave(de.x, de.y), 0]]);
    const veioDe = new Map();
    const abertos = [{ x: de.x, y: de.y, f: h(de.x, de.y) }];
    const fechados = new Set();
    const DIRECOES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    while (abertos.length) {
        let melhor = 0;
        for (let i = 1; i < abertos.length; i++) if (abertos[i].f < abertos[melhor].f) melhor = i;
        const atual = abertos.splice(melhor, 1)[0];
        const ka = chave(atual.x, atual.y);
        if (fechados.has(ka)) continue;
        if (atual.x === para.x && atual.y === para.y) {
            const caminho = [{ x: atual.x, y: atual.y }];
            let k = ka;
            while (veioDe.has(k)) { const p = veioDe.get(k); caminho.unshift({ x: p.x, y: p.y }); k = chave(p.x, p.y); }
            return caminho;
        }
        fechados.add(ka);
        for (const [dx, dy] of DIRECOES) {
            const nx = atual.x + dx; const ny = atual.y + dy;
            if (!livre(nx, ny)) continue;
            if (dx && dy && (!livre(atual.x + dx, atual.y) || !livre(atual.x, atual.y + dy))) continue; // sem cortar quina
            const kn = chave(nx, ny);
            const g = custo.get(ka) + (dx && dy ? Math.SQRT2 : 1);
            if (g < (custo.has(kn) ? custo.get(kn) : Infinity)) {
                custo.set(kn, g);
                veioDe.set(kn, { x: atual.x, y: atual.y });
                abertos.push({ x: nx, y: ny, f: g + h(nx, ny) });
            }
        }
    }
    return reto;
}

// Tira as casas do meio de trechos retos (o caminho fica com poucas curvas, mesmo comprimento).
export function simplificarCaminho(caminho) {
    const lista = caminho || [];
    if (lista.length <= 2) return lista.slice();
    const saida = [lista[0]];
    for (let i = 1; i < lista.length - 1; i++) {
        const a = saida[saida.length - 1]; const b = lista[i]; const c = lista[i + 1];
        const mesmaDirecao = Math.sign(b.x - a.x) === Math.sign(c.x - b.x) && Math.sign(b.y - a.y) === Math.sign(c.y - b.y);
        if (!mesmaDirecao) saida.push(b);
    }
    saida.push(lista[lista.length - 1]);
    return saida;
}

const comprimento3D = (pontos) => pontos.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - pontos[i - 1][0], p[1] - pontos[i - 1][1], p[2] - pontos[i - 1][2]) : 0), 0);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

export function duracaoDoTrajeto(comprimento, voando) {
    const c = Math.max(0, Number(comprimento) || 0);
    return limitar(c * (voando ? SEGUNDOS_POR_CASA_VOANDO : SEGUNDOS_POR_CASA_A_PE) + (voando ? 0.35 : 0), DURACAO_MINIMA, DURACAO_MAXIMA);
}

export const ALTURA_MAXIMA_DE_VOO = 60; // em casas: teto do voo (obstáculos absurdamente altos não jogam ninguém nas nuvens)

export const RAIO_DO_TOKEN = 0.45; // em casas: o corpo do personagem (para o voo não raspar na quina de um prédio)
const PASSO_DE_AMOSTRA = 0.05; // em casas: bem menor que o raio, então nenhuma quina escapa

const distanciaAteCasa = (px, pz, cx, cz) => Math.hypot(Math.max(cx - px, 0, px - (cx + 1)), Math.max(cz - pz, 0, pz - (cz + 1)));

// O que o CORPO do personagem (um disco de RAIO_DO_TOKEN) encontra de relevo indo em linha reta de `a` até `b` (centros, em
// casas), sem contar a casa de partida e a de chegada (o personagem pode estar "dentro" de um obstáculo, como no 2D): a
// maior altura, a distância (casas, ao longo da linha) até o primeiro toque e a distância do último toque até o fim.
export function relevoNaLinha(a, b, alturas, raio = RAIO_DO_TOKEN) {
    const distancia = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const vazio = { maior: 0, primeiro: distancia, ultimo: distancia };
    if (!alturas || !alturas.size) return vazio;
    const partida = chave(Math.floor(a[0]), Math.floor(a[1])); const chegada = chave(Math.floor(b[0]), Math.floor(b[1]));
    const passos = Math.max(1, Math.ceil(distancia / PASSO_DE_AMOSTRA));
    let maior = 0; let primeiro = null; let ultimo = null;
    for (let i = 0; i <= passos; i++) {
        const f = i / passos;
        const px = a[0] + (b[0] - a[0]) * f; const pz = a[1] + (b[1] - a[1]) * f;
        for (let cx = Math.floor(px - raio); cx <= Math.floor(px + raio); cx++) {
            for (let cz = Math.floor(pz - raio); cz <= Math.floor(pz + raio); cz++) {
                const k = chave(cx, cz);
                if (k === partida || k === chegada) continue;
                const h = alturas.get(k);
                if (!(h > 0) || distanciaAteCasa(px, pz, cx, cz) > raio) continue;
                maior = Math.max(maior, h);
                if (primeiro === null) primeiro = f * distancia;
                ultimo = f * distancia;
            }
        }
    }
    if (primeiro === null) return vazio;
    return { maior, primeiro: Math.max(0, primeiro - PASSO_DE_AMOSTRA), ultimo: Math.max(0, distancia - ultimo - PASSO_DE_AMOSTRA) };
}

// Pontos [x, alt, z] de um voo de `a` até `b`: sobe até a altitude de cruzeiro antes do primeiro obstáculo, atravessa por
// cima de tudo e desce depois do último até a altitude de chegada. Sem obstáculo, só uma barriguinha suave.
// `semEnfeite`: passos encadeados (teclado) não ganham a barriguinha, senão cada casa viraria um pulinho no ar.
export function pontosDeVoo(a, b, a0, a1, alturas, { semEnfeite = false } = {}) {
    const distancia = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const { maior, primeiro, ultimo } = relevoNaLinha(a, b, alturas);
    const enfeite = semEnfeite ? 0 : Math.min(2, distancia * 0.08);
    const cruzeiro = Math.min(ALTURA_MAXIMA_DE_VOO, Math.max(a0, a1, maior > 0 ? maior + FOLGA_DE_VOO : 0) + enfeite);
    if (distancia < 1e-6) return [[a[0], a0, a[1]], [b[0], a1, b[1]]];
    const dir = [(b[0] - a[0]) / distancia, (b[1] - a[1]) / distancia];
    // anda no máximo até antes do primeiro obstáculo enquanto sobe (e o mesmo na descida); sem obstáculo, 30% de cada lado
    const avancoSubida = Math.min(maior > 0 ? primeiro : distancia * 0.3, distancia * 0.45);
    const avancoDescida = Math.min(maior > 0 ? ultimo : distancia * 0.3, distancia * 0.45);
    const p1 = [a[0] + dir[0] * avancoSubida, cruzeiro, a[1] + dir[1] * avancoSubida];
    const p2 = [b[0] - dir[0] * avancoDescida, cruzeiro, b[1] - dir[1] * avancoDescida];
    return [[a[0], a0, a[1]], p1, p2, [b[0], a1, b[1]]];
}

// Monta o trajeto de um personagem. `de`/`para` = { x, y, alt } com x, y em casas (inteiros na chegada; a partida pode
// ser fracionária, se ele estava no meio de outro trajeto) e alt em casas acima do chão. Devolve null quando não há o que
// animar (mesmo lugar) ou quando é longe demais (aparece direto).
// `ritmo` (segundos POR PASSO, de ritmoDoEncadeamento): o passo emenda no anterior (teclado segurado). Aí o trajeto curto
// chega ao destino em um ritmo (o tempo até o próximo passo), em velocidade constante, sem acelerar/frear a cada casa e, no
// ar, sem a barriguinha. Por passo, e não por casa: um passo pode andar 1 casa, 1,41 (diagonal) ou 1,33 (subir 2 m numa
// escala de 1,5 m); medido por casa, os passos maiores ficavam para trás, o atraso crescia e o passo parava de emendar.
export function montarTrajeto(de, para, { alturas = new Map(), mapSize = 0, ritmo = null } = {}) {
    const curto = !!de && !!para && Math.hypot(Number(para.x) - Number(de.x), Number(para.y) - Number(de.y)) <= CAMINHO_CURTO_PARA_ENCADEAR;
    const trajeto = montarTrajetoBase(de, para, { alturas, mapSize, encadeado: Number(ritmo) > 0 && curto });
    if (!trajeto || !(Number(ritmo) > 0) || trajeto.comprimento > CAMINHO_CURTO_PARA_ENCADEAR) return trajeto;
    // Um pouco mais que o ritmo: o próximo passo chega um instante antes deste terminar, então ele nunca fica parado
    // entre um passo e outro (o atraso que sobra é pequeno e não cresce).
    return { ...trajeto, encadeado: true, duracao: limitar(Number(ritmo) * FOLGA_DO_ENCADEAMENTO, DURACAO_MINIMA_ENCADEADA, DURACAO_MAXIMA) };
}

function montarTrajetoBase(de, para, { alturas, mapSize, encadeado }) {
    if (!de || !para) return null;
    const ax = Number(de.x); const ay = Number(de.y); const bx = Number(para.x); const by = Number(para.y);
    const a0 = Math.max(0, Number(de.alt) || 0); const a1 = Math.max(0, Number(para.alt) || 0);
    if (![ax, ay, bx, by].every(Number.isFinite)) return null;
    const distancia = Math.hypot(bx - ax, by - ay);
    if (distancia < 1e-6 && Math.abs(a1 - a0) < 1e-6) return null;
    if (distancia > DISTANCIA_PARA_TELEPORTE) return null;
    const voando = a0 > 0.01 || a1 > 0.01;

    if (voando) {
        const pontos = pontosDeVoo([ax + 0.5, ay + 0.5], [bx + 0.5, by + 0.5], a0, a1, alturas, { semEnfeite: encadeado });
        const comprimento = comprimento3D(pontos);
        return { voando: true, pontos, comprimento, duracao: duracaoDoTrajeto(comprimento, true) };
    }

    const inicio = { x: Math.round(ax), y: Math.round(ay) };
    const fim = { x: Math.round(bx), y: Math.round(by) };
    const bruto = caminhoTerrestre(inicio, fim, casasBloqueadas(alturas), mapSize);
    // Sem caminho a pé (destino cercado), a linha reta atravessaria parede: aí ele pula por cima, num voo baixo.
    const semCaminho = bruto.length === 2 && Math.max(Math.abs(fim.x - inicio.x), Math.abs(fim.y - inicio.y)) > 1;
    if (semCaminho && relevoNaLinha([ax + 0.5, ay + 0.5], [bx + 0.5, by + 0.5], alturas).maior > ALTURA_QUE_BLOQUEIA) {
        const pontos = pontosDeVoo([ax + 0.5, ay + 0.5], [bx + 0.5, by + 0.5], a0, a1, alturas);
        const comprimento = comprimento3D(pontos);
        return { voando: true, pontos, comprimento, duracao: duracaoDoTrajeto(comprimento, true) };
    }
    const caminho = simplificarCaminho(bruto);
    const pontos = caminho.map(p => [p.x + 0.5, 0, p.y + 0.5]);
    pontos[0] = [ax + 0.5, a0, ay + 0.5]; // sai de onde está desenhado agora
    if (pontos.length === 1) pontos.push([bx + 0.5, a1, by + 0.5]);
    pontos[pontos.length - 1] = [bx + 0.5, a1, by + 0.5]; // chega exatamente onde as regras dizem
    const comprimento = comprimento3D(pontos);
    return { voando: false, pontos, comprimento, duracao: duracaoDoTrajeto(comprimento, false) };
}

const suavizar = (t) => t * t * (3 - 2 * t);
const saidaRapida = (t) => 1 - Math.pow(1 - t, 2.2); // arremesso: sai disparado e perde velocidade
// Que fração do comprimento já foi percorrida no instante t (0..1): acelera e freia a pé/voando; no arremesso sai disparado;
// encadeado (teclado segurado) vai em velocidade constante, para os passos emendarem sem tranco.
export function progressoNoTrajeto(trajeto, tBruto) {
    const t = limitar(Number(tBruto) || 0, 0, 1);
    if (trajeto?.arremesso) return saidaRapida(t);
    return trajeto?.encadeado ? t : suavizar(t);
}

export const JANELA_DE_ENCADEAMENTO = 0.2; // segundos: um passo que chega até isso depois de parar ainda emenda (NPC: 0,5 s por passo)
export const RITMO_MINIMO = 0.12; // segundos por passo
export const RITMO_MAXIMO = 0.6;
export const CAMINHO_CURTO_PARA_ENCADEAR = 2.5; // casas: só passos curtos emendam (um clique longe anda normal)
export const DURACAO_MINIMA_ENCADEADA = 0.12;
export const FOLGA_DO_ENCADEAMENTO = 1.15;

// O ritmo (segundos por passo) do novo passo, se ele emenda no anterior; senão null. `emMovimento`: ainda andando o trajeto
// anterior; `desdeQueParou`: segundos desde que o anterior terminou; `desdeOInicioAnterior`: segundos desde que o anterior
// começou (o intervalo entre os passos, que vira a velocidade).
export function ritmoDoEncadeamento({ emMovimento = false, desdeQueParou = Infinity, desdeOInicioAnterior = Infinity } = {}) {
    const emenda = emMovimento || Number(desdeQueParou) <= JANELA_DE_ENCADEAMENTO;
    if (!emenda || !Number.isFinite(Number(desdeOInicioAnterior))) return null;
    return limitar(Number(desdeOInicioAnterior), RITMO_MINIMO, RITMO_MAXIMO);
}

// ⌨️ Um passo do teclado, desenhado na hora em que a tecla manda (sem esperar a posição das regras voltar): um trecho
// reto de `de` até `para` ([x, altura, z] em casas, centros) em velocidade constante, em exatamente `ritmo` segundos (o
// intervalo entre os passos). Emendando no fim do anterior, a velocidade não muda de um passo para o outro, mesmo
// voando e subindo ao mesmo tempo. Sem distância, null.
export const RITMO_MINIMO_DO_TECLADO = 0.05;
export function trajetoDoPassoDoTeclado(de, para, ritmo) {
    if (!Array.isArray(de) || !Array.isArray(para) || de.length < 3 || para.length < 3) return null;
    const a = de.map(Number); const b = para.map(Number);
    if (![...a, ...b].every(Number.isFinite)) return null;
    const comprimento = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (comprimento < 1e-6) return null;
    return {
        voando: a[1] > 0.01 || b[1] > 0.01,
        pontos: [a, b],
        comprimento,
        duracao: Math.max(RITMO_MINIMO_DO_TECLADO, Number(ritmo) || 0),
        encadeado: true,
        teclado: true,
    };
}

// No ar, o standee se inclina para o lado em que está indo (como quem plana). `lateral` = casas/s para a direita da câmera.
export const INCLINACAO_MAXIMA_NO_VOO = 0.3; // radianos
export function inclinacaoDoVoo(lateral) {
    const v = Number(lateral) || 0;
    return -limitar(v * 0.08, -INCLINACAO_MAXIMA_NO_VOO, INCLINACAO_MAXIMA_NO_VOO);
}

// Onde o personagem está no instante t (0..1) do trajeto: [x, altura, z] em casas (x, z já no centro da casa). Anda com
// velocidade constante ao longo dos pontos (acelera no começo e freia no fim). O pulinho a pé vem de pulinhoNoTrajeto.
export function posicaoNoTrajeto(trajeto, tBruto) {
    if (!trajeto || !trajeto.pontos?.length) return null;
    const t = limitar(Number(tBruto) || 0, 0, 1);
    const { pontos, comprimento } = trajeto;
    const ultimo = pontos[pontos.length - 1];
    if (t >= 1 || pontos.length === 1) return [ultimo[0], ultimo[1], ultimo[2]];
    const andado = progressoNoTrajeto(trajeto, t) * comprimento;
    let resto = andado;
    let pos = [ultimo[0], ultimo[1], ultimo[2]];
    for (let i = 1; i < pontos.length; i++) {
        const p0 = pontos[i - 1]; const p1 = pontos[i];
        const trecho = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
        if (resto <= trecho || i === pontos.length - 1) {
            const u = trecho > 0 ? limitar(resto / trecho, 0, 1) : 1;
            pos = [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u, p0[2] + (p1[2] - p0[2]) * u];
            break;
        }
        resto -= trecho;
    }
    return pos;
}

// O pulinho de cada passo a pé no instante t (casas), para somar só no desenho: a posição (e a altitude) do personagem
// não inclui o pulinho, senão um movimento interrompido no meio de um passo viraria voo. A fase vem do quanto FALTA
// andar: um passo novo que emenda (mais uma casa para a frente) continua o pulinho de onde estava, sem tranco.
export function pulinhoNoTrajeto(trajeto, tBruto) {
    if (!trajeto || trajeto.voando || !trajeto.pontos?.length) return 0;
    const t = limitar(Number(tBruto) || 0, 0, 1);
    if (t >= 1) return 0;
    const falta = (1 - progressoNoTrajeto(trajeto, t)) * trajeto.comprimento;
    return ALTURA_DO_PASSO * Math.abs(Math.sin(falta * Math.PI));
}

export const TEMPO_PARA_FLUTUAR = 0.8; // segundos: depois de parar no ar, o sobe-e-desce cresce aos poucos (sem tranco)

// Sobe-e-desce de quem está parado no ar. `parado` = segundos desde que parou; `fase` = deslocamento próprio de cada
// personagem (para não flutuarem todos juntos). Começa em zero e cresce suave. Zero no chão.
export function flutuacao(alt, parado, fase = 0) {
    if (!(Number(alt) > 0.01)) return 0;
    const p = Math.max(0, Number(parado) || 0);
    const entrada = Math.min(1, p / TEMPO_PARA_FLUTUAR);
    return ALTURA_FLUTUANDO * entrada * Math.sin(p * 2 + (Number(fase) || 0));
}

// Fase do sobe-e-desce a partir do nome (sempre a mesma para o mesmo personagem).
export function faseDoNome(nome) {
    let h = 0;
    for (const c of String(nome || '')) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
    return ((h >>> 0) % 628) / 100;
}
