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

// Um clique depois de arrastar (girar a câmera) não conta como clique na casa. `delta` = pixels andados (evento do R3F).
export function foiArraste(delta) {
    return numero(delta) > ARRASTE_QUE_NAO_E_CLIQUE;
}
