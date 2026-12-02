// Palco 3D: bonequinhos pulando, torcida, confete e câmera.
// Feito pra ser leve: geometria simples, material toon, sombra falsa e
// resolução que se ajusta sozinha pra segurar 60 fps (inclusive sem placa de vídeo).
import * as THREE from '../vendor/three.module.js';

/* ------------------------------------------------------------------ paletas */

export const CORES_CAMISA = ['#ff4f7a', '#ff8a1f', '#ffd21f', '#3ddc84', '#19c3e6', '#3b82f6', '#8b5cf6', '#ff6fd8', '#ffffff', '#2d2d3a'];
export const PELES = ['#ffe0cc', '#f6c9a0', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'];
export const CORES_CABELO = ['#2b1d14', '#5a3825', '#a0522d', '#e8c07a', '#151515', '#d64532', '#9aa3ad', '#6c4bd8'];
export const CABELOS = [
  { id: 'curto', nome: 'Curto' },
  { id: 'espetado', nome: 'Espetado' },
  { id: 'coque', nome: 'Coque' },
  { id: 'longo', nome: 'Longo' },
  { id: 'bone', nome: 'Boné' },
  { id: 'careca', nome: 'Careca' },
];

export function sorteador(semente = Math.random() * 1e9) {
  let a = semente >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const um = (lista, r) => lista[Math.floor(r() * lista.length) % lista.length];

export function aparenciaAleatoria(r = Math.random) {
  return {
    camisa: um(CORES_CAMISA, r),
    pele: um(PELES, r),
    cabelo: um(CABELOS, r).id,
    corCabelo: um(CORES_CABELO, r),
  };
}

/* ------------------------------------------------------- materiais/geometria */

const CALCA = '#34405e';
let gradiente = null;
const materiais = new Map();
function mat(cor) {
  let m = materiais.get(cor);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: cor, gradientMap: gradiente });
    materiais.set(cor, m);
  }
  return m;
}

let G = null;
function geometrias() {
  if (G) return G;
  G = {
    cabeca: new THREE.SphereGeometry(0.56, 20, 14),
    tronco: new THREE.CapsuleGeometry(0.36, 0.3, 5, 12),
    braco: new THREE.CapsuleGeometry(0.1, 0.3, 3, 8),
    mao: new THREE.SphereGeometry(0.12, 10, 8),
    perna: new THREE.CapsuleGeometry(0.12, 0.14, 3, 8),
    pe: new THREE.SphereGeometry(0.15, 10, 6),
    olho: new THREE.SphereGeometry(0.075, 10, 8),
    brilho: new THREE.SphereGeometry(0.026, 6, 4),
    bochecha: new THREE.CircleGeometry(0.085, 12),
    boca: new THREE.TorusGeometry(0.09, 0.024, 5, 12, Math.PI),
    capa: new THREE.SphereGeometry(0.6, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    espeto: new THREE.ConeGeometry(0.17, 0.42, 7),
    coque: new THREE.SphereGeometry(0.23, 12, 10),
    longo: new THREE.CapsuleGeometry(0.44, 0.45, 5, 12),
    aba: new THREE.CylinderGeometry(0.46, 0.46, 0.05, 16, 1, false, -Math.PI / 2, Math.PI),
    sombra: new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2),
    confete: new THREE.PlaneGeometry(0.11, 0.18),
  };
  return G;
}

function texturaSombra() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(0,0,0,0.55)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/* ------------------------------------------------------------------ boneco */
// O boneco é só um esqueleto de transformações (Object3D sem malha). O desenho é
// instanciado por TIPO de peça: todas as cabeças numa chamada, todos os troncos noutra...
// ~15 chamadas de desenho pra cena inteira, com 4 ou 14 bonecos. No Chrome sem placa de
// vídeo é o número de chamadas que derruba o fps, então isso é o que segura os 60.

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
}

// quantas peças de cada tipo um boneco pode ter
const PECAS_POR_BONECO = { perna: 2, pe: 2, tronco: 1, braco: 2, mao: 2, cabeca: 1, olho: 2, brilho: 2, bochecha: 2, boca: 1, capa: 1, espeto: 7, coque: 1, longo: 1, aba: 1 };

function montarBoneco(ap) {
  const pecas = [];
  const peca = (pai, tipo, cor, m = M()) => {
    const o = new THREE.Object3D();
    o.matrixAutoUpdate = false;
    o.matrix.copy(m);
    pai.add(o);
    pecas.push({ o, tipo, cor, slot: -1 });
  };
  const raiz = new THREE.Object3D();
  const corpo = new THREE.Object3D();
  raiz.add(corpo);

  peca(corpo, 'perna', CALCA, M(-0.16, 0.27, 0));
  peca(corpo, 'perna', CALCA, M(0.16, 0.27, 0));
  peca(corpo, 'pe', CALCA, M(-0.17, 0.09, 0.07, 0, 0, 0, 1, 0.7, 1.35));
  peca(corpo, 'pe', CALCA, M(0.17, 0.09, 0.07, 0, 0, 0, 1, 0.7, 1.35));
  peca(corpo, 'tronco', ap.camisa, M(0, 0.76, 0));

  const ombros = [-1, 1].map((lado) => {
    const o = new THREE.Object3D();
    o.position.set(0.4 * lado, 0.98, 0);
    corpo.add(o);
    peca(o, 'braco', ap.camisa, M(0, -0.2, 0));
    peca(o, 'mao', ap.pele, M(0, -0.43, 0));
    return o;
  });

  const cabeca = new THREE.Object3D();
  cabeca.position.y = 1.52;
  corpo.add(cabeca);

  const PRETO = '#1d1b2e', ROSA = '#ff9fb0';
  peca(cabeca, 'cabeca', ap.pele);
  peca(cabeca, 'bochecha', ROSA, M(-0.32, -0.13, 0.445, 0, -0.55, 0));
  peca(cabeca, 'bochecha', ROSA, M(0.32, -0.13, 0.445, 0, 0.55, 0));
  peca(cabeca, 'boca', PRETO, M(0, -0.17, 0.52, 0, 0, Math.PI));
  const cab = ap.corCabelo;
  const capa = (y, z, rx, cor = cab) => peca(cabeca, 'capa', cor, M(0, y, z, rx));
  switch (ap.cabelo) {
    case 'curto': capa(0.06, -0.06, -0.35); break;
    case 'espetado':
      capa(0.05, -0.06, -0.35);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        peca(cabeca, 'espeto', cab, M(Math.cos(a) * 0.3, 0.52, Math.sin(a) * 0.3 - 0.05, Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6));
      }
      peca(cabeca, 'espeto', cab, M(0, 0.66, -0.02));
      break;
    case 'coque':
      capa(0.06, -0.06, -0.35);
      peca(cabeca, 'coque', cab, M(0, 0.62, -0.18));
      break;
    case 'longo':
      capa(0.06, -0.05, -0.3);
      peca(cabeca, 'longo', cab, M(0, -0.32, -0.2, 0, 0, 0, 1.05, 1, 0.62));
      break;
    case 'bone':
      capa(0.1, 0, -0.12, ap.camisa);
      peca(cabeca, 'aba', ap.camisa, M(0, 0.3, 0.2, 0.12));
      break;
    default: break;
  }

  // olhos com o pivô na altura deles (piscar = escalar em y)
  const olhos = new THREE.Object3D();
  olhos.position.y = 0.05;
  cabeca.add(olhos);
  const olhoM = (x) => M(x, 0, 0.49, 0, 0, 0, 1, 1.35, 0.6);
  for (const x of [-0.19, 0.19]) {
    peca(olhos, 'olho', PRETO, olhoM(x));
    peca(olhos, 'brilho', '#ffffff', olhoM(x).multiply(M(0.025, 0.035, 0.06)));
  }

  return { raiz, corpo, cabeca, ombros, olhos, pecas };
}

/* -------------------------------------------------------------- cenário */
// Céu, chão, morros e nuvens são CSS (estilo.css, fundo do body): pintados uma vez só.
// No Chrome sem placa de vídeo, desenhar esse fundo em 3D a cada quadro custava ~50 fps;
// o canvas é transparente e só desenha bonecos, sombras e confete.

/* -------------------------------------------------------------- a cena */

export function criarCena(canvas, opcoes = {}) {
  const leve = !!opcoes.leve;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance', stencil: false });
  } catch (e) {
    console.warn('WebGL indisponível, seguindo sem 3D', e);
    return null;
  }

  // gradiente toon de 3 tons (luz chapada, cara de desenho)
  const dados = new Uint8Array([110, 190, 255]);
  gradiente = new THREE.DataTexture(dados, 3, 1, THREE.RedFormat);
  gradiente.minFilter = gradiente.magFilter = THREE.NearestFilter;
  gradiente.needsUpdate = true;

  const cena = new THREE.Scene();
  renderer.setClearColor(0x000000, 0);

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
  cena.add(new THREE.HemisphereLight('#ffffff', '#9cc7f0', 1.5));
  const sol = new THREE.DirectionalLight('#ffffff', 1.9);
  sol.position.set(4, 8, 6);
  cena.add(sol);

  const MAX_BONECOS = 24;
  const matPecas = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: gradiente });
  const corTmp = new THREE.Color();
  const inst = {};
  for (const [tipo, n] of Object.entries(PECAS_POR_BONECO)) {
    const m = new THREE.InstancedMesh(geometrias()[tipo], matPecas, n * MAX_BONECOS);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, corTmp.set('#ffffff'));
    m.frustumCulled = false;
    m.count = 0;
    cena.add(m);
    inst[tipo] = m;
  }

  // sombras falsas: um quadrado com degradê embaixo de cada boneco, todos numa malha só
  const sombras = new THREE.InstancedMesh(geometrias().sombra, new THREE.MeshBasicMaterial({ map: texturaSombra(), transparent: true, depthWrite: false }), MAX_BONECOS);
  sombras.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sombras.frustumCulled = false;
  sombras.renderOrder = -1;
  sombras.count = 0;
  cena.add(sombras);

  /* ------------------------------ bonecos */
  const bonecos = new Map(); // chave -> boneco
  const torcidaAps = [];
  const rTorcida = sorteador(20261201);
  for (let i = 0; i < (leve ? 5 : 8); i++) torcidaAps.push(aparenciaAleatoria(rTorcida));

  function novoBoneco(chave, ap) {
    const partes = montarBoneco(ap);
    const b = {
      chave, apJson: JSON.stringify(ap), ...partes,
      pos: new THREE.Vector3(), destino: new THREE.Vector3(), escala: 1,
      rotY: 0, olharCamera: true, girando: 0,
      fase: Math.random(), freq: 1 / (0.8 + Math.random() * 0.35),
      A: 0.3, braco: 0.25, cabX: 0, aceno: 0,
      estado: 'idle', estadoAte: 0, voltaPara: 'idle',
      piscaEm: performance.now() / 1000 + Math.random() * 3,
      vagar: false, pausaAte: 0, papel: '', vivo: true,
    };
    return b;
  }

  function definirElenco(specs) {
    const vistos = new Set();
    for (const s of specs) {
      vistos.add(s.chave);
      let b = bonecos.get(s.chave);
      const json = JSON.stringify(s.ap);
      if (b && b.apJson !== json) {
        const nb = novoBoneco(s.chave, s.ap);
        nb.pos.copy(b.pos); nb.destino.copy(b.destino); nb.rotY = b.rotY;
        bonecos.set(s.chave, (b = nb));
      } else if (!b) {
        b = novoBoneco(s.chave, s.ap);
        bonecos.set(s.chave, b);
        b.novo = true;
      }
      b.papel = s.papel;
      b.lado = s.lado;
      b.indice = s.indice;
    }
    for (const [chave, b] of bonecos) {
      if (!vistos.has(chave)) bonecos.delete(chave);
    }
    let i = 0;
    for (const b of bonecos.values()) b.vaga = i < MAX_BONECOS ? i++ : -1;
    sombras.count = i;
    // redistribui as vagas das peças e pinta cada instância com a cor dela
    const usados = {};
    for (const tipo in inst) usados[tipo] = 0;
    for (const b of bonecos.values()) {
      for (const p of b.pecas) {
        if (b.vaga < 0) { p.slot = -1; continue; }
        p.slot = usados[p.tipo]++;
        inst[p.tipo].setColorAt(p.slot, corTmp.set(p.cor));
      }
    }
    for (const tipo in inst) {
      inst[tipo].count = usados[tipo];
      inst[tipo].instanceColor.needsUpdate = true;
    }
  }

  function estado(b, nome, duracao = 0, depois = null) {
    b.estado = nome;
    b.estadoAte = duracao ? relogio + duracao : 0;
    b.voltaPara = depois || (b.papel === 'editor' ? 'parado' : 'idle');
  }

  /* ------------------------------ confete */
  const MAX_CONF = leve ? 140 : 260;
  const confete = new THREE.InstancedMesh(geometrias().confete, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), MAX_CONF);
  confete.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  confete.frustumCulled = false;
  const cp = new Float32Array(MAX_CONF * 3), cv = new Float32Array(MAX_CONF * 3), cr = new Float32Array(MAX_CONF * 3), cw = new Float32Array(MAX_CONF * 3), cvida = new Float32Array(MAX_CONF);
  const CORES_CONF = ['#ff4f7a', '#ffd21f', '#3ddc84', '#19c3e6', '#8b5cf6', '#ff8a1f', '#ffffff'];
  const cor = new THREE.Color();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX_CONF; i++) {
    confete.setMatrixAt(i, zero);
    confete.setColorAt(i, cor.set(CORES_CONF[i % CORES_CONF.length]));
  }
  cena.add(confete);
  let confAtivos = 0, proxConf = 0, chuvaAte = 0, chuvaCores = null;

  function soltarConfete(x, y, z, { vx = 0, vy = 5, espalha = 2.5, cores = null } = {}) {
    const i = proxConf;
    proxConf = (proxConf + 1) % MAX_CONF;
    cp[i * 3] = x; cp[i * 3 + 1] = y; cp[i * 3 + 2] = z;
    cv[i * 3] = vx + (Math.random() - 0.5) * espalha;
    cv[i * 3 + 1] = vy + Math.random() * 2.5;
    cv[i * 3 + 2] = (Math.random() - 0.5) * espalha;
    cr[i * 3] = Math.random() * 6; cr[i * 3 + 1] = Math.random() * 6; cr[i * 3 + 2] = Math.random() * 6;
    cw[i * 3] = (Math.random() - 0.5) * 14; cw[i * 3 + 1] = (Math.random() - 0.5) * 14; cw[i * 3 + 2] = (Math.random() - 0.5) * 10;
    cvida[i] = 3.2 + Math.random() * 1.5;
    if (cores) {
      confete.setColorAt(i, cor.set(cores[Math.floor(Math.random() * cores.length)]));
      confete.instanceColor.needsUpdate = true;
    }
  }

  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpP = new THREE.Vector3(), umV = new THREE.Vector3(1, 1, 1);
  function animarConfete(dt) {
    if (chuvaAte > relogio) {
      const n = Math.random() < dt * (leve ? 30 : 55) ? 1 : 0;
      for (let k = 0; k < n + (Math.random() < 0.5 ? 1 : 0); k++) {
        soltarConfete((Math.random() - 0.5) * vis.largura * 2.1, vis.alto + 2, (Math.random() - 0.5) * 6, { vy: -1, espalha: 1.5, cores: chuvaCores });
      }
    }
    confAtivos = 0;
    for (let i = 0; i < MAX_CONF; i++) {
      if (cvida[i] <= 0) continue;
      cvida[i] -= dt;
      const o = i * 3;
      if (cvida[i] <= 0) { confete.setMatrixAt(i, zero); continue; }
      confAtivos++;
      if (cp[o + 1] > 0.02) {
        cv[o + 1] -= 7 * dt;
        const arrasto = Math.pow(0.12, dt);
        cv[o] *= arrasto; cv[o + 2] *= arrasto;
        if (cv[o + 1] < -1.6) cv[o + 1] = -1.6; // cai planando
        cp[o] += (cv[o] + Math.sin(relogio * 3 + i) * 0.5) * dt;
        cp[o + 1] += cv[o + 1] * dt;
        cp[o + 2] += cv[o + 2] * dt;
        cr[o] += cw[o] * dt; cr[o + 1] += cw[o + 1] * dt; cr[o + 2] += cw[o + 2] * dt;
      } else {
        cp[o + 1] = 0.02; cr[o] = -Math.PI / 2; cr[o + 1] = 0;
      }
      const s = Math.min(1, cvida[i] * 2);
      tmpP.set(cp[o], cp[o + 1], cp[o + 2]);
      tmpQ.setFromEuler(tmpE.set(cr[o], cr[o + 1], cr[o + 2]));
      tmpM.compose(tmpP, tmpQ, umV.set(s, s, s));
      confete.setMatrixAt(i, tmpM);
    }
    confete.instanceMatrix.needsUpdate = true;
  }

  /* ------------------------------ câmera e enquadramento */
  let modoAtual = 'praca';
  let W = 1, H = 1;
  const vis = { largura: 6, alto: 5 }; // meia-largura visível em z=0
  const camPos = new THREE.Vector3(0, 4, 13), camOlho = new THREE.Vector3(0, 1.2, 0);
  const alvoPos = camPos.clone(), alvoOlho = camOlho.clone();
  let orbita = 0;
  let ancoras = null; // () => [{x,y},{x,y}] em px de tela

  function distanciaPara(meiaLargura) {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return Math.max(meiaLargura / (t * camera.aspect), 2.2 / t);
  }

  function enquadrar() {
    const aspecto = camera.aspect;
    if (modoAtual === 'editor') {
      const d = Math.max(6.2, 4.4 / aspecto);
      alvoPos.set(0, 2.1, d);
      alvoOlho.set(0, 1.05, 0);
    } else if (modoAtual === 'praca') {
      const d = distanciaPara(4.6);
      alvoPos.set(Math.sin(orbita) * d, d * 0.3, Math.cos(orbita) * d);
      alvoOlho.set(0, 1.1, 0);
    } else {
      const d = distanciaPara(aspecto > 1 ? 6.6 : 5);
      const perto = modoAtual === 'vitoria' ? 0.88 : 1;
      alvoPos.set(0, d * 0.24 * perto + 0.6, d * perto);
      alvoOlho.set(0, modoAtual === 'vitoria' ? 1.5 : 1.6, 0);
    }
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dz = alvoPos.length();
    vis.alto = dz * t + 1;
    vis.largura = dz * t * aspecto;
  }

  // área "janela": um pedaço da projeção de tela cheia (placar: as âncoras são em px da tela).
  // área "própria": o canvas é um palco à parte, com a câmera centrada nele.
  function aplicarDesvio() {
    if (area && !area.propria) camera.setViewOffset(W, H, area.x, area.y, area.w, area.h);
    else camera.clearViewOffset();
  }

  const raio = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const planoChao = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const planoFrente = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  // a câmera "de destino" (pra posicionar já no lugar final, sem esperar o movimento)
  const camAlvo = camera.clone();
  function prepararCamAlvo() {
    camAlvo.copy(camera);
    camAlvo.position.copy(alvoPos);
    camAlvo.lookAt(alvoOlho);
    camAlvo.clearViewOffset();
    camAlvo.updateMatrixWorld();
    camAlvo.updateProjectionMatrix();
  }
  function raioDaTela(px, py) {
    prepararCamAlvo();
    ndc.set((px / W) * 2 - 1, -(py / H) * 2 + 1);
    raio.setFromCamera(ndc, camAlvo);
    return raio.ray;
  }
  function noChao(px, py) {
    const p = new THREE.Vector3();
    return raioDaTela(px, py).intersectPlane(planoChao, p) ? p : null;
  }
  function noPlanoZ(px, py, z) {
    const p = new THREE.Vector3();
    return raioDaTela(px, py).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), p) ? p : null;
  }
  function naFrente(px, py) {
    const p = new THREE.Vector3();
    return raioDaTela(px, py).intersectPlane(planoFrente, p) ? p : null;
  }

  /* ------------------------------ posicionamento por modo */
  function posicionar(teleporte = false) {
    atualizarRecorte();
    enquadrar();
    atualizarChao();
    const lista = [...bonecos.values()];
    const torcida = lista.filter((b) => b.papel === 'torcida');
    const lados = [0, 1].map((l) => lista.filter((b) => b.papel === 'lado' && b.lado === l).sort((a, b) => a.indice - b.indice));

    if (modoAtual === 'praca') {
      lista.forEach((b, i) => {
        b.vagar = true;
        b.olharCamera = false;
        b.escala = 1;
        if (teleporte || b.novo) {
          const a = (i / lista.length) * Math.PI * 2;
          b.pos.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6);
          b.destino.copy(b.pos);
        }
      });
    } else if (modoAtual === 'editor') {
      lista.forEach((b) => {
        b.vagar = false; b.olharCamera = false; b.escala = 1;
        b.pos.set(0, 0, 0); b.destino.set(0, 0, 0);
      });
    } else {
      // torcida em arco atrás das colunas
      const n = torcida.length;
      torcida.forEach((b, i) => {
        const u = n === 1 ? 0.5 : i / (n - 1);
        const x = (u - 0.5) * vis.largura * 1.9;
        const z = -4.2 - Math.cos((u - 0.5) * Math.PI) * 2.2 - (i % 2) * 1.2;
        b.destino.set(x, 0, z);
        b.vagar = false; b.olharCamera = true; b.escala = 1;
        if (teleporte || b.novo) b.pos.copy(b.destino);
      });
      // jogadores ao lado da sua coluna (numa faixa de profundidade fixa, pra não ficarem
      // gigantes na frente da câmera); na vitória quem bateu vem pro meio
      const pts = ancoras ? ancoras() : null;
      const Z_TIME = 0.1;
      lados.forEach((membros, l) => {
        const lado = l === 0 ? -1 : 1;
        const vencendo = modoAtual === 'vitoria' && vencedorLado === l;
        let bx = null;
        if (vencendo) bx = 0;
        else if (modoAtual === 'vitoria') bx = lado * vis.largura * 0.62;
        else if (pts && pts[l]) bx = noPlanoZ(pts[l].x, pts[l].y, Z_TIME)?.x ?? null;
        if (bx == null) bx = lado * vis.largura * 0.75;
        const bz = vencendo ? -0.3 : modoAtual === 'vitoria' ? -1 : Z_TIME;
        membros.forEach((b, k) => {
          const off = membros.length > 1 ? (k === 0 ? -1 : 1) : 0;
          const dx = vencendo ? off * 0.75 : off * 0.45 * lado;
          const dz = vencendo ? 0 : off * 0.45;
          b.destino.set(bx + dx, 0, bz + dz);
          b.vagar = false; b.olharCamera = true; b.escala = 1;
          if (teleporte || b.novo) b.pos.copy(b.destino);
        });
      });
    }
    for (const b of lista) b.novo = false;
  }

  /* ------------------------------ animação dos bonecos */
  function animarBoneco(b, dt) {
    if (b.estadoAte && relogio > b.estadoAte) { b.estado = b.voltaPara; b.estadoAte = 0; }
    let A = 0.32, f = b.freq, braco = 0.28, cabX = 0, aceno = 0, girar = false;
    switch (b.estado) {
      case 'parado': A = 0.16; f = 1.05; break;
      case 'pulo': A = 1.15; f = 1.55; braco = 2.65; girar = true; break;
      case 'festa': A = 0.95; f = 1.7; braco = 2.6; aceno = 1; girar = b.indice % 2 === 0; break;
      case 'torcida': A = 0.6; f = 1.6; braco = 2.3; aceno = 0.6; break;
      case 'triste': A = 0; braco = 0.06; cabX = 0.48; break;
      default: break;
    }
    const k = Math.min(1, dt * 7);
    b.A += (A - b.A) * k;
    b.braco += (braco - b.braco) * k;
    b.cabX += (cabX - b.cabX) * k;
    b.aceno += (aceno - b.aceno) * k;

    const faseAntes = b.fase;
    b.fase += dt * f;
    const frac = b.fase % 1;
    const h = b.A * 4 * frac * (1 - frac);
    // squash ao tocar o chão, estica no ar
    const contato = b.A > 0.05 ? Math.max(0, 1 - Math.min(frac, 1 - frac) / 0.13) : 0;
    const respira = b.A <= 0.05 ? Math.sin(relogio * 2.4 + b.fase) * 0.02 : 0;
    const sy = 1 - 0.16 * contato * Math.min(1, b.A * 2) + 0.05 * (1 - contato) * Math.min(1, b.A) + respira;
    const sxz = 1 + 0.09 * contato * Math.min(1, b.A * 2);
    b.corpo.position.y = h;
    b.corpo.scale.set(sxz, sy, sxz);
    b.corpo.rotation.z = b.estado === 'triste' ? Math.sin(relogio * 1.8 + b.fase) * 0.05 : 0;

    // o giro só começa/termina quando o pé toca o chão (frac ~ 0), então não dá tranco
    if (Math.floor(b.fase) !== Math.floor(faseAntes)) b.girando = girar ? 1 : 0;
    const giro = b.girando ? frac * Math.PI * 2 : 0;

    const balanco = Math.sin(b.fase * Math.PI * 2) * 0.25 * Math.min(1, b.A * 2);
    const ac = b.aceno * Math.sin(relogio * 13 + b.fase) * 0.35;
    b.ombros[0].rotation.z = -(b.braco + balanco + ac);
    b.ombros[1].rotation.z = b.braco + balanco - ac;
    b.cabeca.rotation.x = b.cabX;
    b.cabeca.rotation.z = Math.sin(relogio * 3 + b.fase * 2) * 0.06;

    // piscar
    if (relogio > b.piscaEm) {
      const t = relogio - b.piscaEm;
      const s = t < 0.12 ? 0.12 : 1.35;
      b.olhos.scale.y = s / 1.35;
      if (t >= 0.12) b.piscaEm = relogio + 1.8 + Math.random() * 3.5;
    }

    // andar (só avança no ar: parece que vai pulando)
    if (b.vagar && relogio > b.pausaAte && b.pos.distanceTo(b.destino) < 0.15) {
      const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 3;
      b.destino.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      b.pausaAte = relogio + 0.5 + Math.random() * 2.5;
    }
    tmpP.subVectors(b.destino, b.pos);
    tmpP.y = 0;
    const dist = tmpP.length();
    let rotAlvo = b.rotY;
    if (dist > 0.05) {
      const vel = (b.vagar ? 1.5 : 4.5) * (h > 0.02 || b.A < 0.05 ? 1 : 0.15);
      b.pos.addScaledVector(tmpP.normalize(), Math.min(dist, vel * dt));
      if (dist > 0.4) rotAlvo = Math.atan2(tmpP.x, tmpP.z);
    }
    if (b.olharCamera && dist <= 0.4) rotAlvo = Math.atan2(camPos.x - b.pos.x, camPos.z - b.pos.z) * 0.7;
    if (b.papel === 'editor') {
      b.rotY += dt * 0.6; // vitrine girando devagar
    } else {
      let dr = rotAlvo - b.rotY;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      b.rotY += dr * Math.min(1, dt * 6);
    }

    b.raiz.position.copy(b.pos);
    b.raiz.rotation.y = b.rotY + giro;
    b.raiz.scale.setScalar(b.escala);
    if (b.vaga >= 0) {
      const ss = (1 - Math.min(0.55, h * 0.38)) * b.escala; // a sombra fica no chão e encolhe no pulo
      sombras.setMatrixAt(b.vaga, tmpM.compose(tmpP.set(b.pos.x, 0.015, b.pos.z), tmpQ.identity(), umV.set(ss, 1, ss)));
    }
  }

  /* ------------------------------ laço e governador de qualidade */
  let relogio = 0, ultimo = performance.now(), quadros = 0, janela = 0, fps = 60;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const tetoEscala = leve ? 0.7 : Math.min(dpr, 1.5);
  let escala = leve ? 0.6 : Math.min(dpr, 1);
  let semSubirAte = 0, bomSeguidos = 0;
  let vencedorLado = null;

  // Recorte: no placar o canvas começa um pouco acima das colunas (a faixa dos números
  // não tem 3D). No Chrome sem placa de vídeo o custo é misturar o canvas transparente
  // com o resto da página a cada quadro, proporcional à ÁREA dele: menos área, mais fps.
  let area = null, fnArea = null, chaveArea = '';
  function ajustarTamanho() {
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    const a = area || { x: 0, y: 0, w: W, h: H };
    renderer.setPixelRatio(escala);
    renderer.setSize(Math.max(1, a.w), Math.max(1, a.h), false);
    canvas.style.left = a.x + 'px';
    canvas.style.top = a.y + 'px';
    canvas.style.width = a.w + 'px';
    canvas.style.height = a.h + 'px';
    camera.aspect = area?.propria ? a.w / a.h : W / H;
    camera.updateProjectionMatrix();
  }
  function atualizarRecorte() {
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    let a = modoAtual === 'vitoria' || !fnArea ? null : fnArea();
    if (a) {
      const x = Math.max(0, Math.round(a.x)), y = Math.max(0, Math.round(a.y));
      a = { x, y, w: Math.max(1, Math.min(W - x, Math.round(a.w))), h: Math.max(1, Math.min(H - y, Math.round(a.h))), propria: !!a.propria };
    }
    const chave = a ? `${a.x},${a.y},${a.w},${a.h},${a.propria}` : '';
    if (chave !== chaveArea) { chaveArea = chave; area = a; ajustarTamanho(); }
  }

  // o "chão" é um degradê no fundo do body; aqui ele vai pra baixo dos bonecos
  const _pc = new THREE.Vector3();
  function naTela(x, y, z) {
    _pc.set(x, y, z).project(camAlvo);
    const a = area && area.propria ? area : { x: 0, y: 0, w: W, h: H };
    return { x: a.x + ((_pc.x + 1) / 2) * a.w, y: a.y + ((1 - _pc.y) / 2) * a.h };
  }
  let chaoAntes = '';
  function atualizarChao() {
    prepararCamAlvo();
    const R = modoAtual === 'editor' ? 1.5 : modoAtual === 'praca' ? 4.2 : vis.largura * 0.85;
    const cz = modoAtual === 'placar' || modoAtual === 'vitoria' ? 0.3 : 0;
    const c = naTela(0, 0, cz), lx = naTela(R, 0, cz), fr = naTela(0, 0, cz + R), tr = naTela(0, 0, cz - R);
    const v = [c.x, (fr.y + tr.y) / 2, Math.abs(lx.x - c.x), Math.max(16, Math.abs(fr.y - tr.y) / 2)].map((n) => Math.round(n) + 'px');
    const chave = v.join();
    if (chave === chaoAntes) return;
    chaoAntes = chave;
    const st = document.body.style;
    st.setProperty('--chao-x', v[0]); st.setProperty('--chao-y', v[1]);
    st.setProperty('--chao-w', v[2]); st.setProperty('--chao-h', v[3]);
  }
  function redimensionar() {
    ajustarTamanho();
    posicionar(false);
  }

  // Baixa a resolução quando o fps cai, mas desfaz se baixar não ajudou (quando o
  // gargalo é a composição da página, resolução menor só deixa o boneco borrado).
  let teste = null, semBaixarAte = 0;
  function governar(dt) {
    quadros++;
    janela += dt;
    if (janela < 1) return;
    fps = quadros / janela;
    quadros = 0; janela = 0;
    if (document.hidden) { teste = null; return; }
    if (teste) {
      const ajudou = fps >= teste.fps + 3;
      if (!ajudou) {
        escala = teste.escala;
        semBaixarAte = relogio + 20;
        redimensionar();
      }
      teste = null;
      return;
    }
    if (fps < 52 && escala > 0.55 && relogio > semBaixarAte) {
      teste = { escala, fps };
      escala = Math.max(0.55, escala - (fps < 35 ? 0.15 : 0.08));
      semSubirAte = relogio + 12;
      bomSeguidos = 0;
      redimensionar();
    } else if (fps > 58.5 && escala < tetoEscala && relogio > semSubirAte) {
      if (++bomSeguidos >= 4) {
        escala = Math.min(tetoEscala, escala + 0.05);
        bomSeguidos = 0;
        redimensionar();
      }
    } else bomSeguidos = 0;
  }

  function quadro(agora) {
    const dt = Math.min(0.05, Math.max(0, (agora - ultimo) / 1000));
    ultimo = agora;
    relogio += dt;

    if (modoAtual === 'praca') {
      orbita += dt * 0.08;
      enquadrar();
    }
    const kc = Math.min(1, dt * 2.6);
    camPos.lerp(alvoPos, kc);
    camOlho.lerp(alvoOlho, kc);
    camera.position.copy(camPos);
    camera.lookAt(camOlho);
    aplicarDesvio();

    for (const b of bonecos.values()) {
      animarBoneco(b, dt);
      if (b.vaga < 0) continue;
      b.raiz.updateMatrixWorld(true);
      for (const p of b.pecas) inst[p.tipo].setMatrixAt(p.slot, p.o.matrixWorld);
    }
    for (const tipo in inst) inst[tipo].instanceMatrix.needsUpdate = true;
    sombras.instanceMatrix.needsUpdate = true;
    animarConfete(dt);

    renderer.render(cena, camera);
    governar(dt);
    requestAnimationFrame(quadro);
  }

  window.addEventListener('resize', redimensionar);
  redimensionar();
  requestAnimationFrame((t) => { ultimo = t; quadro(t); });

  /* ------------------------------ API */
  const torcidaSpecs = () => torcidaAps.map((ap, i) => ({ chave: 'torcida' + i, ap, papel: 'torcida', indice: i }));

  return {
    get fps() { return fps; },
    get escala() { return escala; },
    get chamadas() { return renderer.info.render.calls; },

    praca(lista, fnAreaPalco, completar = true) {
      modoAtual = 'praca';
      fnArea = fnAreaPalco || null;
      vencedorLado = null;
      const specs = lista.slice(0, 10).map((p, i) => ({ chave: 'j:' + p.id, ap: p.ap, papel: 'praca', indice: i }));
      const extras = completar || !specs.length ? torcidaSpecs().slice(0, Math.max(0, 6 - specs.length)) : [];
      definirElenco([...specs, ...extras]);
      for (const b of bonecos.values()) estado(b, 'idle');
      posicionar(false);
    },

    editor(ap, fnAreaPalco) {
      modoAtual = 'editor';
      fnArea = fnAreaPalco || fnArea;
      vencedorLado = null;
      definirElenco([{ chave: 'editor', ap, papel: 'editor', indice: 0 }]);
      for (const b of bonecos.values()) estado(b, 'parado');
      posicionar(true);
    },

    /** lados: [[{id, ap}], [{id, ap}]] ; fnAncoras: () => [{x,y},{x,y}] */
    placar(lados, fnAncoras, fnAreaPalco) {
      modoAtual = 'placar';
      vencedorLado = null;
      ancoras = fnAncoras;
      fnArea = fnAreaPalco || null;
      const specs = [];
      lados.forEach((membros, l) => membros.forEach((p, k) => specs.push({ chave: `l${l}:${k}:${p.id}`, ap: p.ap, papel: 'lado', lado: l, indice: k })));
      definirElenco([...specs, ...torcidaSpecs()]);
      for (const b of bonecos.values()) estado(b, 'idle');
      posicionar(true);
    },

    reposicionar() { posicionar(false); },

    comemorar(lado, forte = false) {
      for (const b of bonecos.values()) {
        if (b.papel === 'lado' && b.lado === lado) estado(b, 'pulo', forte ? 2.6 : 1.7);
        else if (b.papel === 'torcida') estado(b, 'torcida', forte ? 2.2 : 1.1);
      }
    },

    lamentar(lado) {
      for (const b of bonecos.values()) {
        if (b.papel === 'lado' && b.lado === lado) estado(b, 'triste', 1.8);
      }
    },

    vitoria(lado, cores) {
      modoAtual = 'vitoria';
      vencedorLado = lado;
      for (const b of bonecos.values()) {
        if (b.papel === 'lado') estado(b, b.lado === lado ? 'festa' : 'triste');
        else estado(b, 'festa');
      }
      posicionar(false);
      chuvaAte = relogio + 7;
      chuvaCores = cores || null;
    },

    fimVitoria() {
      if (modoAtual !== 'vitoria') return;
      modoAtual = 'placar';
      vencedorLado = null;
      chuvaAte = 0;
      for (const b of bonecos.values()) estado(b, 'idle');
      posicionar(false);
    },

    /** rajada de confete saindo de um ponto da tela */
    rajada(px, py, n = 40, cores = null) {
      const p = naFrente(px, py);
      if (!p) return;
      for (let i = 0; i < n; i++) soltarConfete(p.x, p.y, p.z + 0.5, { vy: 4.5, espalha: 5, cores });
    },

    pausar(v) { renderer.domElement.style.visibility = v ? 'hidden' : ''; },
    get confetesNoAr() { return confAtivos; },
  };
}
