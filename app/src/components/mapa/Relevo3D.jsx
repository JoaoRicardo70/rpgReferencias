import React, { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { Object3D, Color, DodecahedronGeometry, IcosahedronGeometry } from 'three';
import { FORMAS_RELEVO, agruparPorForma, encaixeDaParte, materialDaParte, corDaInstancia, alturaDoAndar } from '../../core/relevo3D';
import { foiArraste } from '../../core/camera3D';

// Objetos auxiliares só para montar matrizes e cores das peças (não entram na cena).
const auxiliar = new Object3D();
const corAuxiliar = new Color();
const DEITADO = Math.PI / 2;
const GIRO_PIRAMIDE = Math.PI / 4; // as 4 faces do cone alinhadas com as paredes da casa
const RAIO_PIRAMIDE = Math.SQRT1_2; // a ponta das faces chega nos cantos de uma casa de largura 1
const RAIO_PRISMA = 0.5; // colunas de rocha de 6 lados que não invadem a casa vizinha (sem faces sobrepostas piscando)
const BRANCO = '#ffffff'; // com cor por instância, o material fica branco e a instância dá o tom

// Dodecaedro e icosaedro do three não têm vértice no eixo Y (não chegam a ±0.5). Esticados para altura exata 1, o topo
// da peça fica exatamente na altura da regra, como todas as outras formas. Uma de cada, compartilhada.
function comAlturaUm(g) {
    g.computeBoundingBox();
    const alto = g.boundingBox.max.y - g.boundingBox.min.y;
    if (alto > 0) g.scale(1, 1 / alto, 1);
    g.computeBoundingBox();
    return g;
}
const DODECAEDRO = comAlturaUm(new DodecahedronGeometry(0.5));
const ICOSAEDRO = comAlturaUm(new IcosahedronGeometry(0.5, 1));

// Geometrias de altura 1, centradas, para a escala de cada peça dar o tamanho certo.
function Geometria({ tipo }) {
    switch (tipo) {
        case 'cone': return <coneGeometry args={[0.5, 1, 12]} />;
        case 'piramide': return <coneGeometry args={[RAIO_PIRAMIDE, 1, 4]} />;
        case 'esfera': return <sphereGeometry args={[0.5, 12, 10]} />;
        case 'cilindro': return <cylinderGeometry args={[0.5, 0.5, 1, 12]} />;
        case 'prisma': return <cylinderGeometry args={[RAIO_PRISMA, RAIO_PRISMA, 1, 6]} />;
        case 'octaedro': return <octahedronGeometry args={[0.5]} />;
        case 'dodecaedro': return <primitive object={DODECAEDRO} attach="geometry" dispose={null} />;
        case 'icosaedro': return <primitive object={ICOSAEDRO} attach="geometry" dispose={null} />;
        default: return <boxGeometry args={[1, 1, 1]} />;
    }
}

// 🏢 Janelas na fachada, desenhadas no próprio material (sem textura de imagem): uma grade por andar em cada parede,
// com parte das janelas acesas. A posição vem do mundo, então prédios de qualquer altura e largura têm janelas do mesmo
// tamanho, alinhadas entre as casas vizinhas do mesmo prédio. O teto fica liso.
const VERTICE_JANELAS = `
varying vec3 vJanelaPos;
varying vec3 vJanelaNormal;
`;
const FRAGMENTO_JANELAS = `
varying vec3 vJanelaPos;
varying vec3 vJanelaNormal;
uniform vec3 uJanelaVidro;
uniform vec3 uJanelaLuz;
uniform float uJanelaAcesas;
uniform float uJanelaForca;
uniform float uJanelaPorCasa;
uniform float uJanelaLargura;
uniform float uJanelaAltura;
uniform float uJanelaAndar;
float janelaSorteio(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;
// Por andar: uma faixa (laje) entre os andares; janelas com caixilho, uma divisória no meio das largas e o reflexo do céu
// no alto do vidro; as acesas com força e tom um pouco diferentes (cortina, lâmpada). O térreo é a vitrine (vidro mais
// alto e mais luz). Perto do chão a fachada escurece um pouco (a rua faz sombra), o que dá peso ao prédio.
const APLICAR_JANELAS = `
if (abs(vJanelaNormal.y) < 0.5) {
    bool lateralX = abs(vJanelaNormal.x) > 0.5;
    float u = lateralX ? vJanelaPos.z : vJanelaPos.x;
    float coluna = u * uJanelaPorCasa;
    float andarH = max(uJanelaAndar, 0.001);
    float andar = vJanelaPos.y / andarH;
    float terreo = 1.0 - step(1.0, andar);
    float fu = fract(coluna);
    float fv = fract(andar);
    float meiaL = mix(uJanelaLargura, min(0.92, uJanelaLargura + 0.25), terreo) * 0.5;
    float meiaA = mix(uJanelaAltura, min(0.86, uJanelaAltura + 0.25), terreo) * 0.5;
    float centroV = mix(0.5, 0.45, terreo);
    float naJanela = step(0.5 - meiaL, fu) * step(fu, 0.5 + meiaL) * step(centroV - meiaA, fv) * step(fv, centroV + meiaA);
    // caixilho: uma borda fina por dentro da janela e, nas largas, uma divisória no meio
    float bordaU = min(fu - (0.5 - meiaL), (0.5 + meiaL) - fu);
    float bordaV = min(fv - (centroV - meiaA), (centroV + meiaA) - fv);
    float caixilho = naJanela * (1.0 - step(0.035, min(bordaU, bordaV * 0.6)));
    caixilho = max(caixilho, naJanela * step(0.62, meiaL * 2.0) * (1.0 - step(0.018, abs(fu - 0.5))));
    float vidro = naJanela * (1.0 - caixilho);
    float lado = lateralX ? sign(vJanelaNormal.x) * 3.0 : sign(vJanelaNormal.z) * 7.0;
    vec2 celula = vec2(floor(coluna) + lado * 101.0, floor(andar) + lado);
    float sorteio = janelaSorteio(celula);
    float acesa = step(1.0 - min(1.0, uJanelaAcesas + terreo * 0.35), sorteio);
    float tom = janelaSorteio(celula + 17.3);
    float alturaNaJanela = clamp((fv - (centroV - meiaA)) / max(2.0 * meiaA, 0.001), 0.0, 1.0);
    // laje entre os andares e sombra da rua
    float laje = (1.0 - step(0.06, fv)) * (1.0 - naJanela);
    diffuseColor.rgb *= mix(1.0, 0.78, laje);
    diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, andarH * 2.5, vJanelaPos.y));
    vec3 vidroCor = mix(uJanelaVidro, uJanelaVidro * 1.9 + vec3(0.05, 0.07, 0.09), smoothstep(0.55, 1.0, alturaNaJanela) * 0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, vidroCor, vidro);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, caixilho);
    vec3 luz = uJanelaLuz * mix(vec3(1.0), vec3(1.08, 0.94, 0.8), step(0.7, tom)) * mix(0.55, 1.0, tom);
    float cortina = mix(1.0, 0.65, step(0.82, tom) * step(alturaNaJanela, 0.45));
    totalEmissiveRadiance += vidro * acesa * luz * uJanelaForca * cortina * mix(1.0, 1.25, terreo);
}
`;

function useMaterialComJanelas(janelas, escala) {
    const uniforms = useMemo(() => ({
        uJanelaVidro: { value: new Color() },
        uJanelaLuz: { value: new Color() },
        uJanelaAcesas: { value: 0 },
        uJanelaForca: { value: 0 },
        uJanelaPorCasa: { value: 3 },
        uJanelaLargura: { value: 0.6 },
        uJanelaAltura: { value: 0.5 },
        uJanelaAndar: { value: 2 },
    }), []);
    useLayoutEffect(() => {
        if (!janelas) return;
        uniforms.uJanelaVidro.value.set(janelas.vidro);
        uniforms.uJanelaLuz.value.set(janelas.luz);
        uniforms.uJanelaAcesas.value = janelas.acesas;
        uniforms.uJanelaForca.value = janelas.forca;
        uniforms.uJanelaPorCasa.value = janelas.porCasa;
        uniforms.uJanelaLargura.value = janelas.largura;
        uniforms.uJanelaAltura.value = janelas.altura;
        uniforms.uJanelaAndar.value = alturaDoAndar(escala);
    }, [uniforms, janelas, escala]);

    const aoCompilar = useCallback((shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = VERTICE_JANELAS + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
    vJanelaPos = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
#else
    vJanelaPos = (modelMatrix * vec4(position, 1.0)).xyz;
#endif
    vJanelaNormal = normal;`);
        shader.fragmentShader = FRAGMENTO_JANELAS + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${APLICAR_JANELAS}`);
    }, [uniforms]);
    return janelas ? aoCompilar : undefined;
}

const chaveDoPrograma = () => 'relevo-janelas';
const chaveSemJanelas = () => 'relevo-liso';
const SEM_ALTERACAO = () => {}; // material comum: o shader do three fica como está

// Uma peça (ex.: o telhado das casas) de todos os blocos dessa forma num único desenho (instancedMesh).
function PecasDaParte({ parte, blocos, aoClicarCasa, escala }) {
    const malha = useRef(null);

    useLayoutEffect(() => {
        const m = malha.current;
        if (!m || typeof m.setMatrixAt !== 'function') return;
        blocos.forEach((b, i) => {
            const { posicao, escala: tamanho, deitado } = encaixeDaParte(b, parte);
            auxiliar.position.set(posicao[0], posicao[1], posicao[2]);
            auxiliar.rotation.set(0, parte.geometria === 'piramide' ? GIRO_PIRAMIDE : 0, deitado ? DEITADO : 0);
            auxiliar.scale.set(tamanho[0], tamanho[1], tamanho[2]);
            auxiliar.updateMatrix();
            m.setMatrixAt(i, auxiliar.matrix);
            if (typeof m.setColorAt === 'function') m.setColorAt(i, corAuxiliar.set(corDaInstancia(parte, b)));
        });
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        // Sem isso o clique (raycast) continua usando o tamanho antigo das peças.
        if (typeof m.computeBoundingSphere === 'function') m.computeBoundingSphere();
    }, [blocos, parte]);

    // Clicar numa peça é clicar na casa dela, igual ao 2D.
    const clicar = useCallback((e) => {
        e.stopPropagation();
        if (foiArraste(e?.delta)) return; // arrastou para girar a câmera: não foi um clique na casa
        const b = blocos[e.instanceId];
        if (b && aoClicarCasa) aoClicarCasa(b.x, b.y, e); // o evento vai junto (Alt+clique marca "Olhem aqui")
    }, [blocos, aoClicarCasa]);

    const material = materialDaParte(parte);
    const aoCompilar = useMaterialComJanelas(parte.janelas, escala);
    return (
        <instancedMesh ref={malha} args={[undefined, undefined, blocos.length]} castShadow receiveShadow onClick={aoClicarCasa ? clicar : undefined}>
            <Geometria tipo={parte.geometria} />
            <meshStandardMaterial
                color={BRANCO}
                emissive={material.brilho}
                emissiveIntensity={material.emissao}
                roughness={parte.janelas ? 0.6 : 0.85}
                metalness={parte.janelas ? 0.15 : 0}
                flatShading
                onBeforeCompile={aoCompilar || SEM_ALTERACAO}
                customProgramCacheKey={aoCompilar ? chaveDoPrograma : chaveSemJanelas}
            />
        </instancedMesh>
    );
}

export default function Relevo3D({ blocos, aoClicarCasa, escala }) {
    const grupos = useMemo(() => agruparPorForma(blocos), [blocos]);
    return (
        <group>
            {Object.entries(grupos).map(([forma, lista]) => FORMAS_RELEVO[forma].map((parte, i) => (
                // A quantidade de peças é fixa no instancedMesh: mudou, monta outro.
                <PecasDaParte key={`${forma}-${i}-${lista.length}`} parte={parte} blocos={lista} aoClicarCasa={aoClicarCasa} escala={escala} />
            )))}
        </group>
    );
}
