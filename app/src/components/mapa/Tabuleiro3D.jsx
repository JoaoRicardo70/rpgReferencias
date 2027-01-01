import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Canvas, events as eventosPadrao } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import { TextureLoader as THREE_TextureLoader, SRGBColorSpace, CanvasTexture, Object3D, RepeatWrapping } from 'three';
import Relevo3D from './Relevo3D';
import Grama3D from './Grama3D';
import Regua3D from './Regua3D';
import Zonas3D from './Zonas3D';
import Clima3D from './Clima3D';
import Pings3D from './Pings3D';
import AjudaControles3D from './AjudaControles3D';
import AvisosSexta3D from './AvisosSexta3D';
import CapturadorDaCena3D from './CapturadorDaCena3D';
import useStore from '../../stores/useStore';
import { mapaEstaNaTela } from '../../core/navegacao';
import { modoNavegacaoEfetivo } from '../../core/telaCelular';
import { jaViuAjuda, marcarAjudaVista } from '../../core/ajuda3D';
import { teclaDoPing } from '../../core/ping3D';
import { ambienteComClima, climaDaCena } from '../../core/clima3D';
import { zonasParaO3D } from '../../core/zonas3D';
import { medirRegua, teclaDaRegua } from '../../core/regua3D';
import TokenAnimado3D from './TokenAnimado3D';
import CeuGradiente from './CeuGradiente';
import ControleDeCamera3D from './ControleDeCamera3D';
import EfeitosArremesso3D from './EfeitosArremesso3D';
import EfeitosPoder3D from './EfeitosPoder3D';
import Desabamento3D from './Desabamento3D';
import { DURACAO_DO_DESABAMENTO, crateraDoArremesso } from '../../core/desabamento3D';
import MovimentoPorTeclado3D from './MovimentoPorTeclado3D';
import { relevoDaCena, metrosPorCasa, metrosEmCasas, casaDoPonto, COR_ARREDORES, COR_CHAO_SEM_IMAGEM } from '../../core/relevo3D';
import { ambienteDaCena, limitesDaCamera, limitarAlvo } from '../../core/arredores3D';
import { alturasDoRelevo } from '../../core/movimento3D';
import { fundoGeradoDaCena, chaveDoFundo } from '../../core/cenariosGerados';
import { arremessoDoToken } from '../../core/arremesso3D';
import { blocosEmVolta } from '../../core/enfeites3D';
import { CAMERA_LIVRE, CAMERA_SEGUIR, CAMERA_PRIMEIRA_PESSOA, DISTANCIA_MINIMA_SEGUINDO, EVENTO_TRAVA_RECUSADA, foiArraste } from '../../core/camera3D';
import { opcoesDaQualidade, proximaQualidade, chaveDaCena, lerQualidadeSalva, salvarQualidade } from '../../core/qualidade3D';
import { canvasDosArredoresGerados, canvasDosArredoresDaImagem, ladoDosArredores, canvasDoChao3D, canvasDeGranulado } from './cenarioArredores';

const GRANULADO_POR_CASA = 1.5; // quantas repetições do granulado por casa

// 🎯 Mouse travado (1ª pessoa, ControleDeCamera3D.jsx): o cursor some e a posição dele não muda, então os cliques e o
// passar do mouse valem para o CENTRO da tela (onde fica a mira). Solto, tudo como sempre.
export function eventosComMira(store) {
    const base = eventosPadrao(store);
    return {
        ...base,
        compute(evento, estado) {
            const tela = estado.gl && estado.gl.domElement;
            if (typeof document !== 'undefined' && tela && document.pointerLockElement === tela) {
                estado.pointer.set(0, 0);
                estado.raycaster.setFromCamera(estado.pointer, estado.camera);
                return;
            }
            base.compute(evento, estado);
        },
    };
}

// Acompanha se o mouse está travado no tabuleiro (para mostrar a mira e a dica certa).
// `recusada`: o navegador (ou o app de desktop antigo) não deixou travar o mouse; aí a dica manda arrastar.
function useMouseTravado(ativo) {
    const [travado, setTravado] = useState(false);
    const [recusada, setRecusada] = useState(false);
    useEffect(() => {
        if (!ativo || typeof window === 'undefined') { setRecusada(false); return undefined; }
        const aoRecusar = () => setRecusada(true);
        window.addEventListener(EVENTO_TRAVA_RECUSADA, aoRecusar);
        return () => window.removeEventListener(EVENTO_TRAVA_RECUSADA, aoRecusar);
    }, [ativo]);
    useEffect(() => {
        if (!ativo || typeof document === 'undefined') { setTravado(false); return undefined; }
        const ver = () => setTravado(!!document.pointerLockElement && !!document.pointerLockElement.closest?.('.tabuleiro3d'));
        ver();
        document.addEventListener('pointerlockchange', ver);
        return () => document.removeEventListener('pointerlockchange', ver);
    }, [ativo]);
    return { travado, recusada };
}
const RELEVO_DO_GRANULADO = 0.5;

// ⚙️ Nitidez de uma textura: a qualidade é um TETO sobre a nitidez própria dela (imagem do Mestre 16, chão e
// paisagem gerados 8). Na Alta fica tudo como sempre foi. Só reenvia para a placa quando muda.
const ANISOTROPIA_DA_IMAGEM = 16;
const ANISOTROPIA_GERADA = 8;
function ajustarAnisotropia(textura, anisotropia) {
    if (!textura || textura.anisotropy === anisotropia) return;
    textura.anisotropy = anisotropia;
    textura.needsUpdate = true;
}

// 🌄 Paisagem em volta das casas: o terreno do cenário continua para fora (ou a imagem do Mestre, borrada), e mais longe
// um chão na cor do horizonte, que some na névoa. Não é clicável: fora das casas não há jogo.
function Paisagem({ cena, mapSize, mapTexture, ambiente, escuro, anisotropia = 8 }) {
    const centro = mapSize / 2;
    const fundo = fundoGeradoDaCena(cena);
    const chave = fundo ? chaveDoFundo(fundo) : '';
    const [textura, setTextura] = useState(null);
    // Desenhada logo depois de abrir (não trava o botão do 3D); só refaz quando o fundo, a imagem ou o céu mudam.
    useEffect(() => {
        if (escuro) { setTextura(null); return undefined; }
        let criada = null;
        const tarefa = setTimeout(() => {
            const canvas = chave ? canvasDosArredoresGerados(fundo, mapSize, ambiente.horizonte) : canvasDosArredoresDaImagem(mapTexture?.image, mapSize, ambiente.horizonte);
            if (!canvas) { setTextura(null); return; }
            criada = new CanvasTexture(canvas);
            criada.colorSpace = SRGBColorSpace;
            criada.anisotropy = Math.min(ANISOTROPIA_GERADA, anisotropia);
            setTextura(criada);
        }, 0);
        return () => { clearTimeout(tarefa); if (criada) criada.dispose(); };
    }, [chave, mapSize, mapTexture, escuro, ambiente.horizonte]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { ajustarAnisotropia(textura, Math.min(ANISOTROPIA_GERADA, anisotropia)); }, [textura, anisotropia]);
    const lado = ladoDosArredores(mapSize);
    return (
        <>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centro, -0.03, centro]} receiveShadow>
                <planeGeometry args={[lado, lado]} />
                {/* key: a textura chega depois; um material novo é compilado já com ela (o antigo não "vê" o map novo). */}
                {textura ? <meshStandardMaterial key={textura.uuid} map={textura} roughness={0.95} /> : <meshStandardMaterial key="sem-textura" color={COR_ARREDORES} roughness={0.95} />}
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centro, -0.06, centro]}>
                <planeGeometry args={[mapSize * 24, mapSize * 24]} />
                {/* Mesmo material (e mesma luz) da paisagem: onde ela se dissolve no horizonte, as duas cores batem. */}
                <meshStandardMaterial color={ambiente.horizonte} roughness={0.95} />
            </mesh>
        </>
    );
}

// ☀️ Sol com sombras: a caixa de sombra cobre o tabuleiro inteiro (e um pouco em volta), mirando o centro.
// ⚙️ `sombras` / `mapaDeSombra`: pela qualidade escolhida (a luz é recriada quando o tamanho do mapa de sombra muda).
function LuzDoSol({ mapSize, ambiente, sombras = true, mapaDeSombra = 2048 }) {
    const centro = mapSize / 2;
    const alvo = useMemo(() => {
        const o = new Object3D();
        o.position.set(centro, 0, centro);
        return o;
    }, [centro]);
    const meia = mapSize * 0.85;
    return (
        <>
            <primitive object={alvo} />
            <directionalLight
                key={mapaDeSombra}
                position={[centro + mapSize * (ambiente.direcaoSol?.[0] ?? 0.6), mapSize * (ambiente.direcaoSol?.[1] ?? 1.4), centro + mapSize * (ambiente.direcaoSol?.[2] ?? 0.35)]}
                target={alvo}
                color={ambiente.sol}
                intensity={ambiente.forcaSol}
                castShadow={sombras}
                shadow-mapSize={[mapaDeSombra, mapaDeSombra]}
                shadow-bias={-0.0004}
                shadow-normalBias={0.02}
                shadow-camera-left={-meia}
                shadow-camera-right={meia}
                shadow-camera-top={meia}
                shadow-camera-bottom={-meia}
                shadow-camera-near={1}
                shadow-camera-far={mapSize * 5}
            />
            <hemisphereLight args={[ambiente.luzCeu, ambiente.luzChao, ambiente.forcaAmbiente]} />
        </>
    );
}

// 🏔️ O relevo é o MESMO do mapa 2D: as alturas das casas que as regras usam (obstáculos do cenário + marcas do Mestre),
// na escala da cena. A casa (x, y) ocupa [x, x+1] × [y, y+1] no chão; a imagem da cena cobre exatamente as casas, como no 2D.
// 🎥 `focoNome`: o personagem que eu movo (a câmera pode seguir ele ou ver pelos olhos dele). 💥 `arremesso`: o efeito do
// último arremesso enquanto é animado (useEfeitoArremessoAtivo), ou null. ⌨️ `moverPorTeclado(x, y, z)`: grava um passo do
// teclado (WASD/Espaço/Shift nos modos Seguir e 1ª pessoa); `intervaloDoTeclado`: segundos entre passos segurando a tecla.
// ✨ `efeitosPoder`: os golpes do feed que estão sendo animados agora (useEfeitosDePoder3D, em EfeitosPoder3D.jsx).
// 🎯 `alvoNome`: o personagem mirado (anel vermelho no pé dele).
export default function Tabuleiro3D({ mapSize, tokens, moverJogador, mapUrl, inspecionarToken, escuro = false, cena = null, focoNome = null, arremesso = null, moverPorTeclado = null, intervaloDoTeclado, efeitosPoder = null, alvoNome = null, alcanceRegua = null, zonas = null, zonasSemNome = false, pings = null, aoPingar = null, corDe = null, cenaId = 'default' }) {
    const [mapTexture, setMapTexture] = useState(null);
    const [statusMundo, setStatusMundo] = useState('pronto');
    const [modoCamera, setModoCamera] = useState(CAMERA_LIVRE);
    // 💤 Mapa escondido (outra aba aberta): a cena para de desenhar e volta de onde estava quando o Mapa reaparece.
    const naTela = useStore(s => mapaEstaNaTela(s.abaAtiva, modoNavegacaoEfetivo(s.modoNavegacao, s.naTelaDeCelular)));
    const posicoes = useRef(new Map()); // onde cada token está desenhado agora (TokenAnimado3D escreve, a câmera lê)
    const passoPrevisto = useRef(null); // ⌨️🔮 o último passo do teclado (MovimentoPorTeclado3D escreve, o token do foco desenha na hora)
    const tokenDoFoco = focoNome ? (tokens || []).find(tk => tk.nome === focoNome) : null;
    const focoNoMapa = !!tokenDoFoco;
    const primeiraPessoa = modoCamera === CAMERA_PRIMEIRA_PESSOA;
    // Saiu do Mapa (ou trocou de personagem): a câmera volta a ser livre.
    useEffect(() => { if (!focoNoMapa && modoCamera !== CAMERA_LIVRE) setModoCamera(CAMERA_LIVRE); }, [focoNoMapa, modoCamera]);
    const sairDaPrimeiraPessoa = useCallback(() => setModoCamera(CAMERA_SEGUIR), []);
    // ⌨️ O teclado só anda com o personagem quando o tabuleiro está em uso: o último clique foi dentro dele. Clicou fora
    // (no chat, na ficha...), as teclas voltam a ser da página (Espaço rola, setas, botões).
    const caixa = useRef(null);
    const [tabuleiroTocado, setTabuleiroTocado] = useState(false);
    // Com o Mapa escondido (outra aba aberta pela Sexta, por atalho...), as teclas são da página; voltando, valem de novo.
    const tabuleiroEmUso = tabuleiroTocado && naTela;
    useEffect(() => {
        const tocar = (e) => setTabuleiroTocado(!!caixa.current && caixa.current.contains(e.target));
        document.addEventListener('pointerdown', tocar, true);
        return () => document.removeEventListener('pointerdown', tocar, true);
    }, []);
    // ❔ Dica de controles: abre sozinha na primeira vez neste computador; o botão ❔ abre de novo. É um cartão no canto
    // que não trava nada (dá para já ir andando e testando com ele aberto).
    const [ajudaAberta, setAjudaAberta] = useState(() => !jaViuAjuda());
    const fecharAjuda = useCallback(() => { marcarAjudaVista(); setAjudaAberta(false); }, []);
    const tecladoLigado = !!moverPorTeclado && focoNoMapa && modoCamera !== CAMERA_LIVRE;

    // 📏 Régua: mede do meu personagem (ou, sem ele no mapa, do 1º clique) até onde o mouse aponta; clicar fixa o fim
    // (clicar de novo solta). Ligada, os cliques no tabuleiro medem em vez de mover. Botão, tecla R; Esc desliga.
    const [reguaLigada, setReguaLigada] = useState(false);
    const [reguaInicio, setReguaInicio] = useState(null);
    const [reguaFim, setReguaFim] = useState(null);
    const [reguaFixa, setReguaFixa] = useState(false);
    const reguaNaCasa = useRef(''); // a última casa apontada (só troca o fim quando a casa muda)
    const alternarRegua = useCallback(() => {
        setReguaLigada(l => !l);
        setReguaInicio(null); setReguaFim(null); setReguaFixa(false);
        reguaNaCasa.current = '';
    }, []);
    useEffect(() => {
        if (!naTela || (!tabuleiroEmUso && !reguaLigada)) return undefined; // Mapa escondido: R e Esc são da página
        const aoApertar = (e) => {
            if (e.defaultPrevented) return;
            // R liga sempre que o tabuleiro está em uso; ligada, R e Esc desligam (menos escrevendo num campo).
            if (teclaDaRegua(e) && (tabuleiroEmUso || reguaLigada)) { e.preventDefault(); alternarRegua(); return; }
            if (e.code !== 'Escape' || !reguaLigada || e.repeat) return;
            const tag = e.target && e.target.tagName ? String(e.target.tagName).toUpperCase() : '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
            // Na 1ª pessoa, o Esc é de sair dela (ou de soltar o mouse): a régua continua ligada.
            if (primeiraPessoa || document.pointerLockElement) return;
            alternarRegua();
        };
        window.addEventListener('keydown', aoApertar);
        return () => window.removeEventListener('keydown', aoApertar);
    }, [naTela, tabuleiroEmUso, reguaLigada, alternarRegua, primeiraPessoa]);
    // 📍 "Olhem aqui": G marca a casa apontada (mouse ou mira), Alt+clique marca a casa clicada, e o botão deixa o
    // próximo clique marcar. O ping vai para todos (services/ping.js); aqui só se decide onde.
    const [pingArmado, setPingArmado] = useState(false);
    const casaApontada = useRef(null); // a casa sob o mouse/mira agora (sem desenhar de novo a cada casa)
    // Altura do ping: de um personagem na casa; senão, o topo da estrutura dela (prédio, árvore...); senão o chão.
    const dadosDoPing = useRef({ aoPingar, tokens, alturas: null, escala: 1.5 });
    const pingar = useCallback((x, y) => {
        const d = dadosDoPing.current;
        if (!d.aoPingar) return;
        const tk = (d.tokens || []).find(t => t.x === x && t.y === y);
        const topo = d.alturas && typeof d.alturas.get === 'function' ? Number(d.alturas.get(`${x}_${y}`)) || 0 : 0;
        d.aoPingar(x, y, tk ? Number(tk.z) || 0 : topo * d.escala);
    }, []);
    // A casa apontada é esquecida ao trocar de cena/tamanho (e quando o mouse sai do chão: onPointerOut lá embaixo).
    useEffect(() => { casaApontada.current = null; }, [cenaId, mapSize]);
    // Esc ou trocar a câmera desarmam o botão.
    useEffect(() => { setPingArmado(false); }, [modoCamera]);
    useEffect(() => {
        if (!pingArmado) return undefined;
        const aoApertar = (e) => { if (e.code === 'Escape') setPingArmado(false); };
        window.addEventListener('keydown', aoApertar);
        return () => window.removeEventListener('keydown', aoApertar);
    }, [pingArmado]);
    useEffect(() => {
        if (!tabuleiroEmUso || !aoPingar) return undefined;
        const aoApertar = (e) => {
            if (e.defaultPrevented || !teclaDoPing(e) || !casaApontada.current) return;
            e.preventDefault();
            pingar(casaApontada.current.x, casaApontada.current.y);
        };
        window.addEventListener('keydown', aoApertar);
        return () => window.removeEventListener('keydown', aoApertar);
    }, [tabuleiroEmUso, aoPingar, pingar]);
    const origemDaRegua = tokenDoFoco
        ? { x: tokenDoFoco.x, y: tokenDoFoco.y, z: tokenDoFoco.z, nome: tokenDoFoco.nome }
        : reguaInicio;
    const medidaDaRegua = reguaLigada && origemDaRegua && reguaFim
        ? medirRegua(origemDaRegua, reguaFim, metrosPorCasa(cena), tokenDoFoco ? alcanceRegua : null)
        : null;
    // O ponto de uma casa: um personagem nela (que não seja eu) conta com a altura dele e o nome.
    const pontoNaCasa = useCallback((x, y) => {
        const tk = (tokens || []).find(t => t.x === x && t.y === y && t.nome !== focoNome);
        return tk ? { x, y, z: Number(tk.z) || 0, nome: tk.nome } : { x, y, z: 0, nome: null };
    }, [tokens, focoNome]);
    const medirAte = useCallback((ponto) => {
        reguaNaCasa.current = ponto ? `${ponto.x}_${ponto.y}` : ''; // o mouse voltando para outra casa troca o fim de novo
        if (!tokenDoFoco && (!reguaInicio || reguaFixa)) { // sem personagem: o clique começa (ou recomeça) a medida
            setReguaInicio(ponto); setReguaFim(null); setReguaFixa(false);
            return;
        }
        if (reguaFixa) { setReguaFixa(false); setReguaFim(ponto); return; }
        setReguaFim(ponto); setReguaFixa(true);
    }, [tokenDoFoco, reguaInicio, reguaFixa]);
    const { travado: mouseTravado, recusada: travaRecusada } = useMouseTravado(primeiraPessoa);

    useEffect(() => {
        if (!mapUrl) {
            setMapTexture(null);
            setStatusMundo('pronto');
            return;
        }

        // Carga atrasada não pode repor o chão que já foi tirado (ex.: o personagem ficou Cego no meio).
        let cancelado = false;
        setStatusMundo('carregando');
        const loader = new THREE_TextureLoader();
        // Permite carregar imagens do Discord/Imgur sem bloqueios de segurança (CORS)
        loader.setCrossOrigin('anonymous');

        loader.load(
            mapUrl,
            (texture) => {
                if (cancelado) return;
                texture.anisotropy = ANISOTROPIA_DA_IMAGEM; // a qualidade pode baixar (logo abaixo)
                texture.colorSpace = SRGBColorSpace; // cores iguais às do 2D (sem ficar "lavado")
                setMapTexture(texture);
                setStatusMundo('pronto');
            },
            undefined,
            () => {
                if (cancelado) return;
                console.warn("Imagem não encontrada ou link inválido. A usar o chão padrão.");
                setMapTexture(null);
                setStatusMundo('pronto');
            }
        );
        return () => { cancelado = true; };
    }, [mapUrl]);

    const escala = metrosPorCasa(cena);
    const centro = mapSize / 2;
    // ⚙️ Qualidade gráfica deste computador (core/qualidade3D.js): o botão da barra da câmera troca e guarda.
    const [qualidade, setQualidade] = useState(() => lerQualidadeSalva());
    const opcoes = useMemo(() => opcoesDaQualidade(qualidade), [qualidade]);
    const trocarQualidade = useCallback((e) => {
        setQualidade((q) => { const nova = proximaQualidade(q); salvarQualidade(nova); return nova; });
        if (e && e.detail > 0) e.currentTarget.blur();
    }, []);
    const camera = limitesDaCamera(mapSize);
    // 🕶️ Cego não percebe o relevo (no 2D ele também não vê o cenário nem os escombros).
    const relevo = useMemo(() => (escuro ? [] : relevoDaCena(cena, mapSize)), [cena, mapSize, escuro]);
    const alturas = useMemo(() => alturasDoRelevo(relevo), [relevo]);
    dadosDoPing.current = { aoPingar, tokens, alturas, escala }; // 📍 o pingar lê sempre o mais novo
    // 🌲 O bioma continua em volta do tabuleiro com objetos 3D de verdade (só visual, sem clique; o Cego não vê).
    const fundoDaCena = fundoGeradoDaCena(cena);
    const chaveDoFundoDaCena = fundoDaCena ? chaveDoFundo(fundoDaCena) : '';
    // 🌦️ A hora do dia e o clima da cena (o Mestre escolhe) por cima do céu do bioma; o Cego continua no escuro.
    // ambienteDaCena só lê o bioma, que está na chave do fundo (chaveDoFundo): por isso a chave basta nas dependências.
    const horaDaCena = cena?.hora; const climaDaCenaAtual = cena?.clima;
    const ambiente = useMemo(() => {
        const base = ambienteDaCena(cena, escuro);
        return escuro ? ambienteComClima(base, {}) : ambienteComClima(base, climaDaCena({ hora: horaDaCena, clima: climaDaCenaAtual }));
    }, [chaveDoFundoDaCena, escuro, horaDaCena, climaDaCenaAtual]); // eslint-disable-line react-hooks/exhaustive-deps
    // 🟫 Chão próprio do 3D (cenário gerado): o desenho do 2D sem os objetos que já são 3D. Feito logo depois de abrir;
    // até lá vale a imagem do 2D. Imagem enviada pelo Mestre: é o cenário dele, fica como está.
    const [texturaDoChao, setTexturaDoChao] = useState(null);
    useEffect(() => {
        if (escuro || !fundoDaCena) { setTexturaDoChao(null); return undefined; }
        let criada = null;
        const tarefa = setTimeout(() => {
            const canvas = canvasDoChao3D(fundoDaCena);
            if (!canvas) return;
            criada = new CanvasTexture(canvas);
            criada.colorSpace = SRGBColorSpace;
            criada.anisotropy = ANISOTROPIA_GERADA;
            setTexturaDoChao(criada);
        }, 0);
        // Troca de cena: sai da tela antes de ser descartada (até o chão novo ficar pronto, vale a imagem do 2D).
        return () => { clearTimeout(tarefa); setTexturaDoChao(null); if (criada) criada.dispose(); };
    }, [chaveDoFundoDaCena, escuro]); // eslint-disable-line react-hooks/exhaustive-deps
    // ✨ Relevo fino repetido no chão: de perto ele tem textura, não parece uma foto lisa.
    const granulado = useMemo(() => {
        const canvas = canvasDeGranulado();
        if (!canvas) return null;
        const t = new CanvasTexture(canvas);
        t.wrapS = RepeatWrapping; t.wrapT = RepeatWrapping;
        t.repeat.set(mapSize * GRANULADO_POR_CASA, mapSize * GRANULADO_POR_CASA);
        return t;
    }, [mapSize]);
    useEffect(() => () => granulado?.dispose(), [granulado]);
    const chao = texturaDoChao || mapTexture;
    useEffect(() => { ajustarAnisotropia(mapTexture, Math.min(ANISOTROPIA_DA_IMAGEM, opcoes.anisotropia)); }, [mapTexture, opcoes.anisotropia]);
    useEffect(() => { ajustarAnisotropia(texturaDoChao, Math.min(ANISOTROPIA_GERADA, opcoes.anisotropia)); }, [texturaDoChao, opcoes.anisotropia]);
    // 🏚️ Desabamentos: o último bloco visto em pé em cada casa (o relevo pode já ser escombro quando o efeito chega) e
    // os desabamentos em andamento, cada um vivendo DURACAO_DO_DESABAMENTO (mais que os 2,5 s da animação do 2D).
    const ultimosBlocos = useRef(new Map());
    // Outra cena: os blocos da anterior não valem mais (mesmas casas, outras estruturas).
    const identidadeDaCena = `${cena?.nome || ''}|${chaveDoFundoDaCena}|${mapSize}`;
    useEffect(() => { ultimosBlocos.current = new Map(); }, [identidadeDaCena]);
    useEffect(() => {
        relevo.forEach((b) => { if (b.forma !== 'escombros') ultimosBlocos.current.set(`${b.x}_${b.y}`, b); });
    }, [relevo]);
    const estruturaDe = useCallback((x, y) => ultimosBlocos.current.get(`${x}_${y}`) || null, []);
    const [desabamentos, setDesabamentos] = useState([]);
    const timersDosDesabamentos = useRef(new Set());
    const idDoArremesso = arremesso?.id || '';
    useEffect(() => {
        if (!idDoArremesso || escuro) return;
        const temQuebra = Array.isArray(arremesso?.quebradas) && arremesso.quebradas.length > 0;
        if (!temQuebra && !crateraDoArremesso(arremesso)) return;
        setDesabamentos(lista => (lista.some(d => d.id === idDoArremesso) ? lista : [...lista, { id: idDoArremesso, efeito: arremesso }]));
        const timer = setTimeout(() => {
            timersDosDesabamentos.current.delete(timer);
            setDesabamentos(lista => lista.filter(d => d.id !== idDoArremesso));
        }, DURACAO_DO_DESABAMENTO * 1000);
        timersDosDesabamentos.current.add(timer);
    }, [idDoArremesso]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        const timers = timersDosDesabamentos.current;
        return () => { timers.forEach(clearTimeout); timers.clear(); };
    }, []);
    const enfeites = useMemo(
        () => (escuro || !fundoDaCena ? [] : blocosEmVolta(fundoDaCena, mapSize, escala)),
        [chaveDoFundoDaCena, mapSize, escala, escuro] // eslint-disable-line react-hooks/exhaustive-deps
    );

    // 🌪️ Zonas de Efeito desta cena (a lista já vem filtrada pela cena e pela cegueira do MapaGrelha).
    // A lista chega nova a cada desenho do pai: a chave (só o que muda o desenho) evita refazer as zonas à toa.
    const chaveDasZonas = JSON.stringify((Array.isArray(zonas) ? zonas : []).map(z => z && [z.id, z.x, z.y, z.z, z.raio, z.rgb, z.nome, z.duracao]));
    const zonas3D = useMemo(
        () => zonasParaO3D(zonas, { cenaId: null, escala, mapSize, semNome: zonasSemNome }),
        [chaveDasZonas, escala, mapSize, zonasSemNome] // eslint-disable-line react-hooks/exhaustive-deps
    );

    const handleChaoClick = useCallback((e) => {
        e.stopPropagation();
        if (foiArraste(e?.delta)) return; // arrastou para girar a câmera: não foi um clique na casa
        const casa = casaDoPonto(e.point.x, e.point.z, mapSize);
        if (!casa) return;
        if (aoPingar && (pingArmado || e?.altKey || e?.nativeEvent?.altKey)) { pingar(casa.x, casa.y); setPingArmado(false); return; }
        if (reguaLigada) medirAte(pontoNaCasa(casa.x, casa.y));
        else moverJogador(casa.x, casa.y);
    }, [mapSize, moverJogador, reguaLigada, medirAte, pontoNaCasa, aoPingar, pingArmado, pingar]);
    const clicarNaEstrutura = useCallback((x, y, e) => {
        if (aoPingar && (pingArmado || e?.altKey || e?.nativeEvent?.altKey)) { pingar(x, y); setPingArmado(false); return; }
        if (reguaLigada) medirAte(pontoNaCasa(x, y));
        else moverJogador(x, y);
    }, [reguaLigada, medirAte, pontoNaCasa, moverJogador, aoPingar, pingArmado, pingar]);
    const clicarNoToken = useCallback((nome) => {
        const tk = (tokens || []).find(t => t.nome === nome);
        // 📍 Botão armado: clicar num personagem marca ele ("olhem este aqui").
        if (aoPingar && pingArmado && tk) { pingar(tk.x, tk.y); setPingArmado(false); return; }
        if (!reguaLigada) { if (inspecionarToken) inspecionarToken(nome); return; }
        if (tk && nome !== focoNome) medirAte({ x: tk.x, y: tk.y, z: Number(tk.z) || 0, nome });
    }, [reguaLigada, inspecionarToken, tokens, focoNome, medirAte, aoPingar, pingArmado, pingar]);
    // Passando o mouse (ou a mira) pelo chão com a régua ligada e solta: o fim acompanha a casa apontada.
    const handleChaoPasso = useCallback((e) => {
        const casa = casaDoPonto(e.point.x, e.point.z, mapSize);
        casaApontada.current = casa || null;
        if (!reguaLigada || reguaFixa) return;
        const chave = casa ? `${casa.x}_${casa.y}` : '';
        if (chave === reguaNaCasa.current) return;
        reguaNaCasa.current = chave;
        if (casa) setReguaFim(pontoNaCasa(casa.x, casa.y));
    }, [reguaLigada, reguaFixa, mapSize, pontoNaCasa]);

    // A câmera pode girar e arrastar, mas o ponto para onde olha não sai de cima do tabuleiro.
    const prenderCamera = useCallback((e) => {
        const controles = e?.target;
        if (!controles?.target) return;
        const [x, y, z] = limitarAlvo(controles.target.x, controles.target.y, controles.target.z, mapSize);
        controles.target.set(x, y, z);
    }, [mapSize]);

    if (statusMundo === 'carregando') {
        return (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0a0a', border: '2px solid #0088ff' }}>
                <h2 style={{ color: '#00ffcc', textShadow: '0 0 10px #0088ff', animation: 'pulse 1.5s infinite' }}>
                    ⏳ A conjurar o mundo...
                </h2>
            </div>
        );
    }

    // Clicado com o mouse, o botão perde o foco: senão o Espaço (voar) apertaria o botão de novo. Pelo teclado (Tab + Enter,
    // e.detail 0) o foco fica, para quem navega sem mouse.
    const botaoCamera = (modo, texto, titulo) => (
        <button
            type="button"
            className={`btn-neon camera3d-botao${modoCamera === modo ? ' ativo' : ''}`}
            aria-pressed={modoCamera === modo}
            disabled={modo !== CAMERA_LIVRE && !focoNoMapa}
            title={modo !== CAMERA_LIVRE && !focoNoMapa ? 'Coloque o seu personagem no Mapa primeiro' : titulo}
            onClick={(e) => { setModoCamera(modo); setTabuleiroTocado(true); if (e.detail > 0) e.currentTarget.blur(); }}
        >
            {texto}
        </button>
    );

    return (
        <div className="tabuleiro3d" ref={caixa}>
            {/* 🎥 Câmera: livre, seguindo o meu personagem, ou pelos olhos dele. */}
            <div className="camera3d-barra" role="group" aria-label="Câmera do 3D" data-modo={modoCamera}>
                {botaoCamera(CAMERA_LIVRE, '🎥 Livre', 'Girar e arrastar à vontade')}
                {botaoCamera(CAMERA_SEGUIR, '🎯 Seguir', `A câmera acompanha ${focoNome || 'o seu personagem'}`)}
                {botaoCamera(CAMERA_PRIMEIRA_PESSOA, '👁️ 1ª pessoa', `Ver pelos olhos de ${focoNome || 'o seu personagem'}`)}
                {/* ⚙️ Qualidade gráfica: Alta → Média → Baixa (só neste computador). */}
                <button
                    type="button"
                    className="btn-neon camera3d-botao camera3d-qualidade"
                    data-qualidade={qualidade}
                    title={`Qualidade gráfica: ${opcoes.rotulo.replace(/^\S+\s/, '')} (só neste computador). Clique para trocar; a Baixa tira sombras e brilhos para rodar leve.`}
                    aria-label={`Qualidade gráfica: ${opcoes.rotulo.replace(/^\S+\s/, '')}. Clique para trocar.`}
                    onClick={trocarQualidade}
                >
                    {opcoes.rotulo}
                </button>
                <button
                    type="button"
                    className={`btn-neon camera3d-botao camera3d-regua${reguaLigada ? ' ativo' : ''}`}
                    aria-pressed={reguaLigada}
                    title="Régua (R): mede até onde o mouse aponta, com a mesma conta do alcance. Clique fixa; Esc desliga."
                    onClick={(e) => { alternarRegua(); setTabuleiroTocado(true); if (e.detail > 0) e.currentTarget.blur(); }}
                >
                    📏 Régua
                </button>
                <button
                    type="button"
                    className={`btn-neon camera3d-botao camera3d-ajuda${ajudaAberta ? ' ativo' : ''}`}
                    aria-pressed={ajudaAberta}
                    aria-label="Controles do mapa 3D"
                    title="Controles do mapa 3D"
                    onClick={(e) => { if (ajudaAberta) fecharAjuda(); else setAjudaAberta(true); if (e.detail > 0) e.currentTarget.blur(); }}
                >
                    ❔
                </button>
                {aoPingar && (
                    <button
                        type="button"
                        className={`btn-neon camera3d-botao camera3d-ping${pingArmado ? ' ativo' : ''}`}
                        aria-pressed={pingArmado}
                        title="Olhem aqui (G): marca uma casa para todos verem por alguns segundos. Com o botão, o próximo clique marca; Alt+clique também marca."
                        onClick={(e) => { setPingArmado(a => !a); setTabuleiroTocado(true); if (e.detail > 0) e.currentTarget.blur(); }}
                    >
                        📍 Olhem aqui
                    </button>
                )}
            </div>
            <AjudaControles3D aberta={ajudaAberta} aoFechar={fecharAjuda} temPersonagem={focoNoMapa} />
            {/* 🔔 A Sexta-Feira avisa sozinha: Vida baixa, sua vez, você é o próximo. */}
            <AvisosSexta3D ativo={naTela} />
            {pingArmado && (
                <div className="camera3d-dica">📍 clique na casa que todos devem olhar · G marca onde o mouse aponta</div>
            )}
            {!pingArmado && reguaLigada && (
                <div className="camera3d-dica regua3d-dica">
                    {tokenDoFoco || reguaInicio
                        ? `📏 ${reguaFixa ? (tokenDoFoco ? 'medida fixa · clique de novo para soltar' : 'medida fixa · clique para começar outra') : 'aponte para medir · clique fixa'} · ${primeiraPessoa ? 'R desliga' : 'R ou Esc desliga'}`
                        : `📏 clique onde a medida começa · ${primeiraPessoa ? 'R desliga' : 'R ou Esc desliga'}`}
                </div>
            )}
            {!pingArmado && !reguaLigada && (primeiraPessoa || tecladoLigado) && (
                <div className="camera3d-dica">
                    {tecladoLigado && !tabuleiroEmUso
                        ? 'Clique no tabuleiro para andar com WASD'
                        : `${tecladoLigado ? 'WASD anda · Espaço sobe · Shift desce · ' : ''}${!primeiraPessoa ? 'para onde a câmera olha' : mouseTravado ? 'mexa o mouse para olhar · clique pela mira: anda ou mira no personagem · Esc solta o mouse' : travaRecusada ? 'o navegador não deixou travar o mouse: arraste para olhar · Esc volta' : 'clique no tabuleiro para olhar com o mouse · Esc volta'}`}
                </div>
            )}
            {/* 🎯 A mira do centro, com o mouse travado na 1ª pessoa: os cliques valem onde ela aponta. */}
            {primeiraPessoa && mouseTravado && <div className="camera3d-mira" aria-hidden="true" />}
            {/* className: a cena vira um "andar" próprio, então os nomes (Html) não passam por cima da barra da câmera. */}
            <Canvas key={chaveDaCena(qualidade)} frameloop={naTela ? 'always' : 'never'} className="tabuleiro3d-cena" events={eventosComMira} shadows={opcoes.sombras} dpr={opcoes.dpr} gl={{ antialias: opcoes.antisserrilhado }} camera={{ position: [centro, mapSize * 1.1, mapSize * 1.4], fov: 50, far: 1200 }}>
                {/* 🕶️ Personagem Cego: sem céu, quase sem luz (ambienteDaCena devolve a escuridão). */}
                {/* 👁️ A Sexta-Feira enxerga a cena quando tira uma foto da tela (services/capturaTela.js). */}
                <CapturadorDaCena3D />
                <color attach="background" args={[ambiente.horizonte]} />
                <fog attach="fog" args={[ambiente.horizonte, mapSize * 1.3 * ambiente.nevoa.perto, mapSize * 3.2 * ambiente.nevoa.longe]} />
                {!escuro && <CeuGradiente topo={ambiente.ceuTopo} horizonte={ambiente.horizonte} centro={[centro, 0, centro]} raio={Math.max(450, mapSize * 18)} />}
                <LuzDoSol mapSize={mapSize} ambiente={ambiente} sombras={opcoes.sombras} mapaDeSombra={opcoes.mapaDeSombra} />
                <OrbitControls
                    makeDefault
                    enabled={!primeiraPessoa}
                    enablePan={modoCamera === CAMERA_LIVRE}
                    target={[centro, 0, centro]}
                    minDistance={modoCamera === CAMERA_SEGUIR ? DISTANCIA_MINIMA_SEGUINDO : camera.distanciaMinima}
                    maxDistance={camera.distanciaMaxima}
                    maxPolarAngle={camera.anguloMaximo}
                    onChange={prenderCamera}
                />

                <Paisagem cena={cena} mapSize={mapSize} mapTexture={mapTexture} ambiente={ambiente} escuro={escuro} anisotropia={opcoes.anisotropia} />

                {/* O tabuleiro: a imagem da cena cobre exatamente as casas. */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centro, 0, centro]} receiveShadow onClick={handleChaoClick} onPointerMove={handleChaoPasso} onPointerOut={() => { casaApontada.current = null; }}>
                    <planeGeometry args={[mapSize, mapSize]} />
                    {/* key: trocar a imagem do chão (2D → chão próprio do 3D) compila um material novo já com ela. */}
                    {chao ? (
                        <meshStandardMaterial key={chao.uuid} map={chao} roughness={0.85} bumpMap={(opcoes.granulado && fundoDaCena && granulado) || null} bumpScale={RELEVO_DO_GRANULADO} />
                    ) : (
                        <meshStandardMaterial color={COR_CHAO_SEM_IMAGEM} roughness={0.8} />
                    )}
                </mesh>

                <Relevo3D blocos={relevo} aoClicarCasa={clicarNaEstrutura} escala={escala} />
                {enfeites.length > 0 && <Relevo3D blocos={enfeites} escala={escala} />}
                {/* 🌱 Grama de verdade onde o chão gerado é verde (a qualidade decide quanta; o Cego não vê). */}
                {!escuro && fundoDaCena && opcoes.grama > 0 && (
                    <Grama3D fundo={fundoDaCena} chave={chaveDoFundoDaCena} mapSize={mapSize} alturas={alturas} porCasa={opcoes.grama} />
                )}

                <Grid
                    args={[mapSize, mapSize]}
                    position={[centro, 0.01, centro]}
                    cellSize={1}
                    cellThickness={1}
                    cellColor="#00ffcc"
                    sectionSize={5}
                    sectionThickness={1.5}
                    sectionColor="#0088ff"
                    fadeDistance={mapSize * 3}
                />

                {/* ⌨️ Andar pelo teclado, relativo à câmera (só Seguir e 1ª pessoa). Antes dos tokens: no mesmo quadro o token já sai andando (previsão). */}
                <MovimentoPorTeclado3D
                    ativo={tecladoLigado && tabuleiroEmUso}
                    foco={tokenDoFoco}
                    alturas={alturas}
                    mapSize={mapSize}
                    escala={escala}
                    intervalo={intervaloDoTeclado}
                    aoMover={moverPorTeclado}
                    previsao={passoPrevisto}
                />
                {tokens.map((tk) => (
                    // Altitude em metros (a mesma do 2D) convertida para casas, na proporção do relevo. O token anda/voa até ela.
                    <TokenAnimado3D
                        key={tk.nome}
                        tk={tk}
                        altitude={metrosEmCasas(tk.z, escala)}
                        alturas={alturas}
                        mapSize={mapSize}
                        aoClicar={clicarNoToken}
                        arremesso={arremessoDoToken(arremesso, tk.nome, tk.x, tk.y)}
                        registro={posicoes}
                        escondido={primeiraPessoa && tk.nome === focoNome}
                        mirado={!!alvoNome && tk.nome === alvoNome}
                        previsao={tk.nome === focoNome ? passoPrevisto : null}
                    />
                ))}
                {/* 💥 Onda do impacto e estilhaços do último arremesso (o Cego não vê). */}
                {!escuro && arremesso && (
                    <EfeitosArremesso3D key={arremesso.id} efeito={arremesso} alturaFinal={metrosEmCasas(arremesso.destino?.[2] || 0, escala)} />
                )}
                {/* ✨ Golpes do feed: projétil ou corte até o alvo, impacto na cor do elemento e o número do dano (o Cego não vê). */}
                {!escuro && Array.isArray(efeitosPoder) && efeitosPoder.length > 0 && (
                    <EfeitosPoder3D efeitos={efeitosPoder} posicoes={posicoes} escondido={primeiraPessoa ? focoNome : null} qualidade={qualidade} />
                )}
                {/* 🏚️ Estruturas desabando, poeira e cratera (o Cego não vê). */}
                {!escuro && desabamentos.map(d => <Desabamento3D key={d.id} efeito={d.efeito} estruturaDe={estruturaDe} primeiraPessoa={primeiraPessoa} />)}
                {/* 🌦️ Chuva, neve, relâmpagos e estrelas (o Cego não vê). */}
                {!escuro && <Clima3D ambiente={ambiente} mapSize={mapSize} fator={opcoes.clima ?? 1} />}
                {/* 🌪️ Zonas de Efeito (volume, cor, nome e turnos). */}
                {zonas3D.length > 0 && <Zonas3D zonas={zonas3D} />}
                {/* 📍 "Olhem aqui" de todos (o Cego não vê). */}
                {!escuro && <Pings3D pings={pings} cenaId={cenaId} escala={escala} corDe={corDe} />}
                {/* 📏 A régua (só visual). */}
                {medidaDaRegua && <Regua3D origem={origemDaRegua} destino={reguaFim} medida={medidaDaRegua} escala={escala} fixa={reguaFixa} />}
                {/* Depois dos tokens: no mesmo quadro, a câmera já lê onde eles acabaram de ser desenhados. */}
                <ControleDeCamera3D modo={modoCamera} focoNome={focoNome} posicoes={posicoes} aoSairDaPrimeiraPessoa={sairDaPrimeiraPessoa} alturas={alturas} />
            </Canvas>
        </div>
    );
}
