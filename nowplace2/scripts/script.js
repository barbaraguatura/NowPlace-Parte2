const API_URL = "https://nowplace.onrender.com";

const camera = document.getElementById("camera");
const canvas = document.getElementById("canvas");
const btnFoto = document.getElementById("btnFoto");
const btnRecomecar = document.getElementById("btnRecomecar");
const btnPublicar = document.getElementById("btnPublicar");
const btnBuscar = document.getElementById("btnBuscar");
const instrucao = document.getElementById("instrucao");
const fotoAmbiente = document.getElementById("fotoAmbiente");
const fotoSelfie = document.getElementById("fotoSelfie");
const vazioAmbiente = document.getElementById("vazioAmbiente");
const vazioSelfie = document.getElementById("vazioSelfie");
const descricao = document.getElementById("descricao");
const usuario = document.getElementById("usuario");
const raioKm = document.getElementById("raioKm");
const localizacao = document.getElementById("localizacao");
const statusApi = document.getElementById("statusApi");
const listaPosts = document.getElementById("listaPosts");
const semPost = document.getElementById("semPost");
const criacaoNow = document.getElementById("criacaoNow");
const feedNow = document.getElementById("feedNow");
const carregando = document.getElementById("carregando");

let stream;
let etapa = 1;
let ambiente = null;
let selfie = null;

usuario.value = localStorage.getItem("nowplaceUsuario") || "";

function nomeDoUsuario() {
    return usuario.value.trim();
}

function mostrarStatus(mensagem, tipo = "") {
    statusApi.className = "status-api" + (tipo ? " " + tipo : "");
    statusApi.innerText = mensagem;
}

function mostrarCriacao(mensagem = "") {
    document.body.classList.remove("feed-ativo");
    carregando.classList.add("tela-oculta");
    feedNow.classList.add("tela-oculta");
    criacaoNow.classList.remove("tela-oculta");

    if (mensagem) {
        localizacao.innerText = mensagem;
    }

    abrirCamera("environment");
}

async function mostrarFeed(coordenadas = null) {
    pararCamera();
    carregando.classList.add("tela-oculta");
    criacaoNow.classList.add("tela-oculta");
    feedNow.classList.remove("tela-oculta");
    document.body.classList.add("feed-ativo");
    mostrarStatus("Carregando o feed...");

    try {
        const localAtual = coordenadas || await pegarLocalizacao();
        await buscarPosts(localAtual);
    } catch (erro) {
        console.log(erro);
        mostrarStatus(erro.message, "erro");
    }
}

async function lerResposta(resposta) {
    const dados = await resposta.json().catch(function() {
        return {};
    });

    if (!resposta.ok) {
        throw new Error(dados.mensagem || dados.erro || "Não foi possível concluir a operação.");
    }

    return dados;
}

async function consultarStatusUsuario(nome) {
    const resposta = await fetch(API_URL + "/api/posts/status/" + encodeURIComponent(nome));
    return lerResposta(resposta);
}

async function abrirCamera(tipo) {
    pararCamera();

    try {
        stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: tipo } },
            audio: false
        });

        camera.srcObject = stream;
    } catch (erro) {
        console.log(erro);
        alert("Não foi possível abrir a câmera.");
    }
}

function pararCamera() {
    if (stream) {
        stream.getTracks().forEach(function(track) {
            track.stop();
        });

        stream = null;
    }
}

function tirarFoto() {
    if (!camera.videoWidth) {
        return null;
    }

    let largura = camera.videoWidth;
    let altura = camera.videoHeight;

    if (largura > 700) {
        altura = altura * (700 / largura);
        largura = 700;
    }

    canvas.width = largura;
    canvas.height = altura;

    const contexto = canvas.getContext("2d");
    contexto.drawImage(camera, 0, 0, largura, altura);

    return canvas.toDataURL("image/jpeg", 0.65);
}

btnFoto.addEventListener("click", async function() {
    const foto = tirarFoto();

    if (!foto) {
        alert("Espere a câmera carregar.");
        return;
    }

    if (etapa === 1) {
        ambiente = foto;
        fotoAmbiente.src = ambiente;
        fotoAmbiente.style.display = "block";
        vazioAmbiente.style.display = "none";
        etapa = 2;
        instrucao.innerText = "Agora tire uma selfie.";
        btnFoto.innerText = "Tirar selfie";
        await abrirCamera("user");
        return;
    }

    selfie = foto;
    fotoSelfie.src = selfie;
    fotoSelfie.style.display = "block";
    vazioSelfie.style.display = "none";
    etapa = 3;
    instrucao.innerText = "Fotos prontas.";
    btnFoto.disabled = true;
    btnPublicar.disabled = false;
    pararCamera();
});

btnRecomecar.addEventListener("click", function() {
    prepararNovoNow();
});

function pegarLocalizacao() {
    return new Promise(function(resolve, reject) {
        if (!navigator.geolocation) {
            reject(new Error("Seu navegador não possui geolocalização."));
            return;
        }

        localizacao.innerText = "Buscando localização...";

        navigator.geolocation.getCurrentPosition(
            function(posicao) {
                resolve({
                    lat: posicao.coords.latitude,
                    lng: posicao.coords.longitude
                });
            },
            function() {
                reject(new Error("Permita o acesso à localização."));
            },
            { enableHighAccuracy: true, timeout: 15000 }
        );
    });
}

btnPublicar.addEventListener("click", async function() {
    const nome = nomeDoUsuario();

    if (!nome) {
        alert("Informe seu nome de usuário.");
        usuario.focus();
        return;
    }

    if (!ambiente || !selfie) {
        return;
    }

    btnPublicar.disabled = true;
    btnPublicar.innerText = "Publicando...";
    mostrarStatus("Enviando o Now para a API. A primeira requisição pode demorar alguns segundos.");

    try {
        const status = await consultarStatusUsuario(nome);

        if (status.liberado) {
            alert("Você já publicou um Now nas últimas 24 horas.");
            await mostrarFeed();
            return;
        }

        const coordenadas = await pegarLocalizacao();
        localizacao.innerText = "Localização encontrada. Gerando endereço...";

        const resposta = await fetch(API_URL + "/api/posts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                usuario: nome,
                fotoAmbiente: ambiente,
                fotoSelfie: selfie,
                lat: coordenadas.lat,
                lng: coordenadas.lng,
                legenda: descricao.value.trim()
            })
        });

        const post = await lerResposta(resposta);
        localStorage.setItem("nowplaceUsuario", nome);
        localizacao.innerText = post.endereco || "Localização registrada.";
        mostrarStatus("Now publicado com sucesso!", "sucesso");
        await mostrarFeed(coordenadas);
    } catch (erro) {
        console.log(erro);
        btnPublicar.disabled = false;
        btnPublicar.innerText = "Publicar Now";
        localizacao.innerText = erro.message;
        mostrarStatus(erro.message, "erro");
        alert(erro.message);
    }
});

btnBuscar.addEventListener("click", async function() {
    if (!nomeDoUsuario()) {
        alert("Informe seu nome de usuário.");
        usuario.focus();
        return;
    }

    btnBuscar.disabled = true;
    btnBuscar.innerText = "Buscando...";

    try {
        const coordenadas = await pegarLocalizacao();
        await buscarPosts(coordenadas);
    } catch (erro) {
        console.log(erro);
        mostrarStatus(erro.message, "erro");
    } finally {
        btnBuscar.disabled = false;
        btnBuscar.innerText = "Buscar Nows";
    }
});

usuario.addEventListener("change", function() {
    const nome = nomeDoUsuario();

    if (nome) {
        localStorage.setItem("nowplaceUsuario", nome);
        verificarStatus();
    }
});

async function verificarStatus() {
    const nome = nomeDoUsuario();

    if (!nome) {
        mostrarCriacao();
        return;
    }

    localizacao.innerText = "Verificando se você já publicou hoje...";

    try {
        const dados = await consultarStatusUsuario(nome);

        if (dados.liberado) {
            await mostrarFeed();
        } else {
            mostrarCriacao("Você pode publicar um Now hoje.");
        }
    } catch (erro) {
        mostrarCriacao("Não foi possível verificar o limite diário.");
    }
}

async function buscarPosts(coordenadas) {
    const raio = Number(raioKm.value);

    if (!Number.isFinite(raio) || raio <= 0) {
        throw new Error("Informe um raio de busca válido.");
    }

    mostrarStatus("Buscando Nows próximos...");

    const parametros = new URLSearchParams({
        usuario: nomeDoUsuario(),
        lat: coordenadas.lat,
        lng: coordenadas.lng,
        raioKm: raio
    });

    const resposta = await fetch(API_URL + "/api/posts?" + parametros);
    const dados = await resposta.json().catch(function() {
        return {};
    });

    if (resposta.status === 403) {
        listaPosts.innerHTML = "";
        semPost.style.display = "flex";
        semPost.innerText = dados.mensagem || "Publique um Now para ver os posts próximos.";
        mostrarStatus(semPost.innerText, "erro");
        return;
    }

    if (!resposta.ok) {
        throw new Error(dados.mensagem || dados.erro || "Erro ao buscar os Nows.");
    }

    mostrarPosts(dados);
    mostrarStatus(dados.length + (dados.length === 1 ? " Now encontrado." : " Nows encontrados."), "sucesso");
}

function mostrarPosts(posts) {
    listaPosts.innerHTML = "";

    if (!Array.isArray(posts) || posts.length === 0) {
        semPost.style.display = "flex";
        semPost.innerText = "Nenhum Now encontrado nesse raio.";
        return;
    }

    semPost.style.display = "none";
    posts.forEach(function(post) {
        criarPost(post);
    });
}

function criarPost(dados) {
    const card = document.createElement("article");
    card.className = "post";

    const fotos = document.createElement("div");
    fotos.className = "fotos-post";

    const principal = document.createElement("img");
    principal.className = "foto-principal";
    principal.src = dados.fotoAmbiente;
    principal.alt = "Foto do ambiente publicada por " + dados.usuario;
    principal.draggable = true;

    const menor = document.createElement("img");
    menor.className = "foto-menor";
    menor.src = dados.fotoSelfie;
    menor.alt = "Selfie publicada por " + dados.usuario;
    menor.draggable = true;

    const info = document.createElement("div");
    info.className = "info-post";

    const autor = document.createElement("p");
    autor.className = "autor-post";
    autor.innerText = "@" + dados.usuario;

    const texto = document.createElement("p");
    texto.className = "texto-post";
    texto.innerText = dados.legenda || "Sem descrição";

    const local = document.createElement("p");
    local.className = "local-post";
    local.innerText = dados.endereco || "Localização não informada";

    const tempo = document.createElement("p");
    tempo.className = "tempo-post";
    tempo.innerText = calcularTempo(dados.criadoEm);

    fotos.appendChild(principal);
    fotos.appendChild(menor);
    info.appendChild(autor);
    info.appendChild(texto);
    info.appendChild(local);
    info.appendChild(tempo);
    card.appendChild(fotos);
    card.appendChild(info);
    listaPosts.appendChild(card);

    menor.addEventListener("click", function() {
        trocarFotos(principal, menor);
    });

    principal.addEventListener("dragstart", function(event) {
        event.dataTransfer.setData("text/plain", "foto");
    });

    menor.addEventListener("dragstart", function(event) {
        event.dataTransfer.setData("text/plain", "foto");
    });

    fotos.addEventListener("dragover", function(event) {
        event.preventDefault();
    });

    fotos.addEventListener("drop", function(event) {
        event.preventDefault();
        trocarFotos(principal, menor);
    });
}

function trocarFotos(principal, menor) {
    const fotoTemporaria = principal.src;
    principal.src = menor.src;
    menor.src = fotoTemporaria;
}

function calcularTempo(data) {
    const diferenca = Date.now() - new Date(data).getTime();
    const minutos = Math.max(0, Math.floor(diferenca / 60000));
    const horas = Math.floor(diferenca / 3600000);

    if (minutos < 1) {
        return "Publicado agora";
    }

    if (horas < 1) {
        return "Publicado há " + minutos + " min";
    }

    return "Publicado há " + horas + " h";
}

function prepararNovoNow(abrirNovamente = true) {
    ambiente = null;
    selfie = null;
    etapa = 1;
    fotoAmbiente.src = "";
    fotoSelfie.src = "";
    fotoAmbiente.style.display = "none";
    fotoSelfie.style.display = "none";
    vazioAmbiente.style.display = "flex";
    vazioSelfie.style.display = "flex";
    descricao.value = "";
    localizacao.innerText = "Localização será buscada ao publicar.";
    btnFoto.disabled = false;
    btnFoto.innerText = "Tirar foto";
    btnPublicar.disabled = true;
    btnPublicar.innerText = "Publicar Now";
    instrucao.innerText = "Tire uma foto do lugar onde você está.";

    if (abrirNovamente) {
        abrirCamera("environment");
    }
}

verificarStatus();
