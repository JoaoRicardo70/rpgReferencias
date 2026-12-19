import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { quantidadeDeParticulas } from '../../core/clima3D';

// 🌦️ O clima do tabuleiro 3D (core/clima3D.js decide o quê): chuva (riscos caindo, inclinados pelo vento), neve
// (flocos que descem balançando), relâmpagos (um clarão que acende tudo por um instante) e estrelas de noite.
// As partículas caem pela própria placa de vídeo (a posição é calculada no shader a partir do tempo): nenhum vértice é
// mexido por quadro. Só visual e sem clique.

const nenhumRaio = () => null;
const ALTURA = 22; // casas: de onde a chuva/neve cai
const MARGEM = 6; // casas além da borda do tabuleiro
const TAMANHO_DO_FLOCO = 0.35; // casas (exagerado: um floco real some de longe)

const VERTICE_CHUVA = `uniform float uTempo;
uniform float uAltura;
attribute float aPonta;
attribute float aVel;
varying float vAlfa;
void main() {
    float y = mod(position.y - uTempo * aVel, uAltura);
    vec3 p = vec3(position.x - y * 0.06, y + aPonta * 0.55, position.z);
    vAlfa = 0.35 + 0.4 * aPonta;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAGMENTO_CHUVA = `varying float vAlfa;
void main() { gl_FragColor = vec4(0.72, 0.8, 0.92, vAlfa * 0.55); }`;

const VERTICE_NEVE = `uniform float uTempo;
uniform float uAltura;
uniform float uTamanho;
uniform float uEscala;
attribute float aVel;
attribute float aFase;
void main() {
    float y = mod(position.y - uTempo * aVel, uAltura);
    vec3 p = vec3(position.x + sin(uTempo * 0.7 + aFase) * 0.35, y, position.z + cos(uTempo * 0.5 + aFase) * 0.25);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = max(1.5, uTamanho * uEscala / max(0.5, -mv.z));
    gl_Position = projectionMatrix * mv;
}`;
const FRAGMENTO_NEVE = `void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(1.0, 1.0, 1.0, (1.0 - d * 2.0) * 0.85);
}`;

// Sorteio fixo (mesma chuva a cada montagem, sem Math.random a cada desenho).
function sorteador(semente) {
    let s = semente >>> 0 || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function geometriaDaChuva(n, mapSize) {
    const rng = sorteador(7);
    const pos = new Float32Array(n * 6); const ponta = new Float32Array(n * 2); const vel = new Float32Array(n * 2);
    const lado = mapSize + MARGEM * 2;
    for (let i = 0; i < n; i++) {
        const x = rng() * lado - MARGEM; const y = rng() * ALTURA; const z = rng() * lado - MARGEM; const v = 16 + rng() * 8;
        pos.set([x, y, z, x, y, z], i * 6);
        ponta[i * 2] = 0; ponta[i * 2 + 1] = 1;
        vel[i * 2] = v; vel[i * 2 + 1] = v;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('aPonta', new Float32BufferAttribute(ponta, 1));
    g.setAttribute('aVel', new Float32BufferAttribute(vel, 1));
    return g;
}

function geometriaDaNeve(n, mapSize) {
    const rng = sorteador(11);
    const pos = new Float32Array(n * 3); const vel = new Float32Array(n); const fase = new Float32Array(n);
    const lado = mapSize + MARGEM * 2;
    for (let i = 0; i < n; i++) {
        pos.set([rng() * lado - MARGEM, rng() * ALTURA, rng() * lado - MARGEM], i * 3);
        vel[i] = 0.9 + rng() * 0.9;
        fase[i] = rng() * Math.PI * 2;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('aVel', new Float32BufferAttribute(vel, 1));
    g.setAttribute('aFase', new Float32BufferAttribute(fase, 1));
    return g;
}

function Precipitacao({ tipo, quantidade, mapSize }) {
    // Floco com ~0,35 casa: o tamanho em pixels vem da altura da tela, da densidade dela e do campo de visão.
    const uniforms = useMemo(() => ({ uTempo: { value: 0 }, uAltura: { value: ALTURA }, uTamanho: { value: TAMANHO_DO_FLOCO }, uEscala: { value: 400 } }), []);
    const { size, gl, camera } = useThree();
    useEffect(() => {
        const fov = (Number(camera?.fov) || 50) * Math.PI / 180;
        const densidade = typeof gl?.getPixelRatio === 'function' ? gl.getPixelRatio() : 1;
        uniforms.uEscala.value = ((Number(size?.height) || 600) * densidade) / (2 * Math.tan(fov / 2));
    }, [size?.height, gl, camera?.fov, uniforms]);
    const geometria = useMemo(
        () => (tipo === 'neve' ? geometriaDaNeve(quantidade, mapSize) : geometriaDaChuva(quantidade, mapSize)),
        [tipo, quantidade, mapSize]
    );
    useEffect(() => () => geometria.dispose(), [geometria]);
    useFrame((_, delta) => { uniforms.uTempo.value += Math.min(delta, 0.1); });
    if (tipo === 'neve') {
        return (
            <points geometry={geometria} frustumCulled={false} raycast={nenhumRaio}>
                <shaderMaterial vertexShader={VERTICE_NEVE} fragmentShader={FRAGMENTO_NEVE} uniforms={uniforms} transparent depthWrite={false} />
            </points>
        );
    }
    return (
        <lineSegments geometry={geometria} frustumCulled={false} raycast={nenhumRaio}>
            <shaderMaterial vertexShader={VERTICE_CHUVA} fragmentShader={FRAGMENTO_CHUVA} uniforms={uniforms} transparent depthWrite={false} />
        </lineSegments>
    );
}

// ⚡ Relâmpago: de tempos em tempos (4 a 11 s) um clarão branco-azulado que pisca e some. A luz fica sempre montada
// (apagada sem tempestade): ligar/desligar uma luz faz o three recompilar todos os materiais (um engasgo).
function Relampagos({ ligado }) {
    const luz = useRef(null);
    const proximo = useRef(3);
    const desde = useRef(-1);
    const relogio = useRef(0);
    useFrame((_, delta) => {
        relogio.current += Math.min(delta, 0.1);
        if (relogio.current >= proximo.current) {
            desde.current = relogio.current;
            proximo.current = relogio.current + 4 + Math.random() * 7;
        }
        const t = desde.current < 0 ? 99 : relogio.current - desde.current;
        // Dois pulsos rápidos e o resto apagando.
        const forca = t < 0.08 ? 3.2 : t < 0.16 ? 0.6 : t < 0.26 ? 2.4 : Math.max(0, 2.4 - (t - 0.26) * 8);
        if (luz.current) luz.current.intensity = ligado ? forca : 0;
    });
    return <ambientLight ref={luz} color="#cfd8ff" intensity={0} />;
}

// `ambiente`: o de core/clima3D.js (ambienteComClima). `fator`: a quantidade pela qualidade gráfica.
export default function Clima3D({ ambiente, mapSize, fator = 1 }) {
    if (!ambiente) return null;
    const p = ambiente.particulas;
    const quantidade = p ? quantidadeDeParticulas(p.quantidade, mapSize, fator) : 0;
    return (
        <>
            {ambiente.estrelas && <Stars radius={Math.max(300, mapSize * 10)} depth={80} count={fator >= 1 ? 4000 : 1800} factor={5} saturation={0} fade speed={0.4} />}
            {p && quantidade > 0 && <Precipitacao key={`${p.tipo}-${quantidade}-${mapSize}`} tipo={p.tipo} quantidade={quantidade} mapSize={mapSize} />}
            <Relampagos ligado={!!ambiente.relampagos} />
        </>
    );
}

