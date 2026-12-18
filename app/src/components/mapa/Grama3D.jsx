import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Object3D, SRGBColorSpace } from 'three';
import { tufosDeGrama } from '../../core/grama3D';

// 🌱 Tufos de grama de verdade em cima do chão gerado (core/grama3D.js decide onde): folhas finas que balançam com o
// vento, todas num único desenho (instancedMesh). Só visual: não recebe clique (o clique passa para o chão) e não
// faz sombra (seria caro e quase invisível). A qualidade gráfica decide quantos tufos por casa (Baixa: nenhum).

const FOLHAS = 5;
const LARGURA_DA_FOLHA = 0.045; // casas, na base
const BASE = 0.55; // a base da folha mais escura (sombra entre as folhas), a ponta mais clara
const PONTA = 1.2;
const auxiliar = new Object3D();
const corAuxiliar = new Color();
const nenhumRaio = () => null;

// Um tufo de altura 1: FOLHAS folhas (triângulos) abertas em leque, cada uma um pouco inclinada para fora.
// Normais para cima: a grama acende e escurece com a mesma luz do chão (sem verso preto nas folhas).
function geometriaDoTufo() {
    const pos = []; const cor = []; const normal = [];
    for (let i = 0; i < FOLHAS; i++) {
        const ang = (i / FOLHAS) * Math.PI * 2 + (i % 2) * 0.4;
        const cx = Math.cos(ang); const cz = Math.sin(ang);
        const abre = 0.08 + (i % 3) * 0.05; // quanto a ponta sai do centro
        const altura = 0.75 + ((i * 37) % 5) * 0.06;
        const lx = -cz * LARGURA_DA_FOLHA; const lz = cx * LARGURA_DA_FOLHA;
        const bx = cx * 0.03; const bz = cz * 0.03;
        pos.push(bx - lx, 0, bz - lz, bx + lx, 0, bz + lz, cx * abre, altura, cz * abre);
        cor.push(BASE, BASE, BASE, BASE, BASE, BASE, PONTA, PONTA, PONTA);
        normal.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(cor, 3));
    g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
    return g;
}

// Vento: a ponta balança mais que a base (o deslocamento cresce com a altura ao quadrado), cada tufo na sua fase.
const VENTO = `#include <begin_vertex>
#ifdef USE_INSTANCING
    vec3 tufoNoMundo = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#else
    vec3 tufoNoMundo = vec3(0.0);
#endif
    float curva = position.y * position.y;
    float fase = uTempo * 1.7 + tufoNoMundo.x * 0.45 + tufoNoMundo.z * 0.3;
    transformed.x += (sin(fase) * 0.09 + sin(fase * 2.3 + 1.7) * 0.03) * curva;
    transformed.z += cos(fase * 0.8 + 0.6) * 0.05 * curva;`;

// `chave` = chaveDoFundo(fundo): o fundo é um objeto novo a cada desenho do tabuleiro; os tufos só se refazem quando a
// chave (bioma, semente, detalhe, tamanho), as estruturas ou a qualidade mudam.
export default function Grama3D({ fundo, chave, mapSize, alturas, porCasa }) {
    const malha = useRef(null);
    const tempo = useMemo(() => ({ value: 0 }), []);
    const geometria = useMemo(() => geometriaDoTufo(), []);
    const tufos = useMemo(
        () => tufosDeGrama(fundo, { lado: mapSize, alturas, porCasa }),
        [chave, mapSize, alturas, porCasa] // eslint-disable-line react-hooks/exhaustive-deps
    );

    useLayoutEffect(() => {
        const m = malha.current;
        if (!m || typeof m.setMatrixAt !== 'function') return;
        tufos.forEach((t, i) => {
            auxiliar.position.set(t.x, 0.005, t.z);
            auxiliar.rotation.set(0, t.giro, 0);
            auxiliar.scale.set(1, t.altura, 1);
            auxiliar.updateMatrix();
            m.setMatrixAt(i, auxiliar.matrix);
            if (typeof m.setColorAt === 'function') m.setColorAt(i, corAuxiliar.setRGB(t.cor[0] / 255, t.cor[1] / 255, t.cor[2] / 255, SRGBColorSpace));
        });
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        if (typeof m.computeBoundingSphere === 'function') m.computeBoundingSphere();
    }, [tufos]);

    useEffect(() => () => geometria.dispose(), [geometria]);

    useFrame((_, delta) => { tempo.value += Math.min(delta, 0.1); });

    const aoCompilar = useMemo(() => (shader) => {
        shader.uniforms.uTempo = tempo;
        shader.vertexShader = `uniform float uTempo;\n${shader.vertexShader.replace('#include <begin_vertex>', VENTO)}`;
        // As duas faces da folha com a normal de cima (o three vira a do verso, que ficaria preta).
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
    normal = normalize(vNormal);`);
    }, [tempo]);

    if (tufos.length === 0) return null;
    return (
        // A quantidade de tufos é fixa no instancedMesh: mudou, monta outro (key).
        <instancedMesh key={tufos.length} ref={malha} args={[geometria, undefined, tufos.length]} receiveShadow raycast={nenhumRaio}>
            <meshStandardMaterial
                vertexColors
                side={DoubleSide}
                roughness={0.9}
                metalness={0}
                onBeforeCompile={aoCompilar}
                customProgramCacheKey={() => 'grama-vento'}
            />
        </instancedMesh>
    );
}
