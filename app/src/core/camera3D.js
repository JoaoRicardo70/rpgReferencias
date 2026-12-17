// 🎥 Câmera do 3D: livre (girar e arrastar), seguindo o personagem, ou em primeira pessoa (dos olhos do standee).
// Funções puras; quem mexe na câmera de verdade é components/mapa/ControleDeCamera3D.jsx. Tudo em casas.
import { ALTURA_BASE, ALTURA_PLACA } from './standee3D';

export const CAMERA_LIVRE = 'livre';
export const CAMERA_SEGUIR = 'seguir';
export const CAMERA_PRIMEIRA_PESSOA = 'primeira';
export const MODOS_DE_CAMERA = [CAMERA_LIVRE, CAMERA_SEGUIR, CAMERA_PRIMEIRA_PESSOA];

export const ALTURA_DOS_OLHOS = ALTURA_BASE + ALTURA_PLACA * 0.85; // um pouco abaixo do topo da placa
export const RAPIDEZ_DE_SEGUIR = 6; // quanto maior, mais grudada a câmera fica no personagem
export const SENSIBILIDADE_DO_OLHAR = 0.005; // radianos por pixel arrastado
export const INCLINACAO_MAXIMA = 1.25; // radianos (~72°) para cima ou para baixo
export const ARRASTE_QUE_NAO_E_CLIQUE = 6; // pixels: arrastou mais que isso para girar, então não foi um clique na casa
export const DISTANCIA_AO_FOCAR = 9; // casas: a que distância a câmera fica ao focar/sair da primeira pessoa
export const ALTURA_AO_FOCAR = 7;
export const DISTANCIA_MINIMA_SEGUINDO = 2.5; // seguindo dá para chegar bem perto do personagem
export const LONGE_DEMAIS_AO_FOCAR = 18; // ao começar a seguir, se a câmera está mais longe que isso, ela se aproxima

const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const numero = (v, padrao = 0) => (Number.isFinite(Number(v)) ? Number(v) : padrao);

export function modoDeCameraValido(modo) {
    return MODOS_DE_CAMERA.includes(modo) ? modo : CAMERA_LIVRE;
}

// Fração do caminho que a câmera anda neste quadro para alcançar o alvo (suave e independente da taxa de quadros).
export function fracaoDeSeguir(delta, rapidez = RAPIDEZ_DE_SEGUIR) {
    const d = Math.max(0, numero(delta));
    return 1 - Math.exp(-rapidez * Math.min(d, 0.1));
}

// Quanto mover o alvo da câmera neste quadro: [dx, dy, dz] em direção ao personagem.
export function passoAteOAlvo(alvo, destino, delta, rapidez = RAPIDEZ_DE_SEGUIR) {
    const f = fracaoDeSeguir(delta, rapidez);
    return [0, 1, 2].map(i => (numero(destino?.[i]) - numero(alvo?.[i])) * f);
}

export function limitarInclinacao(inclinacao) {
    return limitar(numero(inclinacao), -INCLINACAO_MAXIMA, INCLINACAO_MAXIMA);
}

// Para onde se olha com este giro (em volta do eixo vertical) e esta inclinação: vetor unitário [x, y, z].
// Giro 0 olha para −Z (o "para frente" padrão do three); a câmera usa rotation (inclinacao, giro, 0) na ordem 'YXZ'.
export function direcaoDoOlhar(giro, inclinacao) {
    const g = numero(giro); const i = limitarInclinacao(inclinacao);
    return [-Math.sin(g) * Math.cos(i), Math.sin(i), -Math.cos(g) * Math.cos(i)];
}

// O giro que olha na direção (dx, dz) no chão. Sem direção, 0.
export function giroParaDirecao(dx, dz) {
    const x = numero(dx); const z = numero(dz);
    if (x === 0 && z === 0) return 0;
    return Math.atan2(-x, -z);
}

// Ao entrar em primeira pessoa: continua olhando para onde a câmera de fora olhava (da câmera para o personagem).
export function giroAoEntrar(camera, personagem) {
    return giroParaDirecao(numero(personagem?.[0]) - numero(camera?.[0]), numero(personagem?.[2]) - numero(camera?.[2]));
}

// Onde ficam os olhos de quem está em [x, altura, z] (altura = os pés do standee).
export function posicaoDosOlhos(personagem) {
    return [numero(personagem?.[0]), numero(personagem?.[1]) + ALTURA_DOS_OLHOS, numero(personagem?.[2])];
}

// Câmera de fora atrás do personagem, olhando na direção do giro: ao focar nele ou ao sair da primeira pessoa.
export function posicaoAtras(personagem, giro, distancia = DISTANCIA_AO_FOCAR, altura = ALTURA_AO_FOCAR) {
    const [fx, , fz] = direcaoDoOlhar(giro, 0);
    return [numero(personagem?.[0]) - fx * distancia, numero(personagem?.[1]) + altura, numero(personagem?.[2]) - fz * distancia];
}

export const FOLGA_DA_CAMERA = 0.6; // casas acima do relevo: a câmera de fora nunca fica dentro de um prédio ou morro

// A altura mínima da câmera de fora sobre o ponto (x, z) do chão: o relevo daquela casa mais a folga. `alturas` vem de
// alturasDoRelevo (em casas, chave "x_y").
export function alturaMinimaDaCamera(alturas, x, z) {
    const cx = Math.floor(numero(x)); const cz = Math.floor(numero(z));
    const relevo = alturas && typeof alturas.get === 'function' ? numero(alturas.get(`${cx}_${cz}`)) : 0;
    return relevo + FOLGA_DA_CAMERA;
}

export const AMOSTRAS_DA_VISTA = 24; // pontos testados na linha câmera → personagem
export const SUBIDA_MAXIMA_PARA_VER = 14; // casas acima do personagem: teto da subida automática (mais que isso fica longe demais)
export const PERTO_DEMAIS_PARA_TAPAR = 0.15; // fração da linha junto ao personagem que não conta (a quina de um prédio colado nele)

// Seguindo: a que altura a câmera precisa estar para a linha até o personagem passar por cima de todo o relevo do meio
// (prédio entre os dois tapa a vista). Devolve a altura mínima da câmera; se nada tapa, -Infinity.
export function alturaParaVerOAlvo(alturas, camera, alvo) {
    if (!alturas || typeof alturas.get !== 'function' || !camera || !alvo) return -Infinity;
    const [cx, cy, cz] = [numero(camera[0]), numero(camera[1]), numero(camera[2])];
    const [ax, ay, az] = [numero(alvo[0]), numero(alvo[1]), numero(alvo[2])];
    const casaDoAlvo = `${Math.floor(ax)}_${Math.floor(az)}`;
    let precisa = -Infinity;
    for (let i = 1; i <= AMOSTRAS_DA_VISTA; i++) {
        const u = i / AMOSTRAS_DA_VISTA; // 0 = personagem, 1 = câmera
        if (u < PERTO_DEMAIS_PARA_TAPAR) continue;
        const x = ax + (cx - ax) * u; const z = az + (cz - az) * u;
        const casa = `${Math.floor(x)}_${Math.floor(z)}`;
        if (casa === casaDoAlvo) continue; // a casa dele mesmo (em cima de um telhado) não tapa
        const h = numero(alturas.get(casa));
        if (!(h > 0)) continue;
        // A linha passa a esta altura neste ponto: ay + (cy − ay)·u. Para passar acima de h + folga, a câmera precisa de:
        precisa = Math.max(precisa, ay + (h + FOLGA_DA_CAMERA - ay) / u);
    }
    return Math.min(precisa, ay + SUBIDA_MAXIMA_PARA_VER);
}

// Um clique depois de arrastar (girar a câmera) não conta como clique na casa. `delta` = pixels andados (evento do R3F).
export function foiArraste(delta) {
    return numero(delta) > ARRASTE_QUE_NAO_E_CLIQUE;
}

// Avisado (window) quando a trava do mouse da 1ª pessoa foi recusada de vez (ControleDeCamera3D.jsx): o
// Tabuleiro3D troca a dica para "arraste para olhar".
export const EVENTO_TRAVA_RECUSADA = 'rpg-trava-mouse-recusada';
