import "../protobuf.min.js";
import "../license_protocol.js";
import {
  AsyncLocalStorage,
  base64toUint8Array,
  stringToUint8Array,
  DeviceManager,
  RemoteCDMManager,
  SettingsManager
} from "../util.js";

const key_container = document.getElementById("key-container");

// ================ Main ================
const enabled = document.getElementById("enabled");
enabled.addEventListener("change", async () => {
  await SettingsManager.setEnabled(enabled.checked);
});

const toggle = document.getElementById("darkModeToggle");
toggle.addEventListener("change", async () => {
  await SettingsManager.setDarkMode(toggle.checked);
  await SettingsManager.saveDarkMode(toggle.checked);
});

const wvd_select = document.getElementById("wvd_select");
wvd_select.addEventListener("change", async () => {
  if (wvd_select.checked) {
    await SettingsManager.saveSelectedDeviceType("WVD");
  }
});

const remote_select = document.getElementById("remote_select");
remote_select.addEventListener("change", async () => {
  if (remote_select.checked) {
    await SettingsManager.saveSelectedDeviceType("REMOTE");
  }
});

const export_button = document.getElementById("export");
export_button.addEventListener("click", async () => {
  const logs = await AsyncLocalStorage.getStorage(null);
  SettingsManager.downloadFile(
    stringToUint8Array(JSON.stringify(logs)),
    "logs.json"
  );
});
// ======================================

// ================ Widevine Device ================
document.getElementById("fileInput").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "OPEN_PICKER_WVD" });
  window.close();
});

const remove = document.getElementById("remove");
remove.addEventListener("click", async () => {
  await DeviceManager.removeSelectedWidevineDevice();
  wvd_combobox.innerHTML = "";
  await DeviceManager.loadSetAllWidevineDevices();
  const selected_option = wvd_combobox.options[wvd_combobox.selectedIndex];
  if (selected_option) {
    await DeviceManager.saveSelectedWidevineDevice(selected_option.text);
  } else {
    await DeviceManager.removeSelectedWidevineDeviceKey();
  }
});

const download = document.getElementById("download");
download.addEventListener("click", async () => {
  const widevine_device = await DeviceManager.getSelectedWidevineDevice();
  SettingsManager.downloadFile(
    base64toUint8Array(await DeviceManager.loadWidevineDevice(widevine_device)),
    `${widevine_device}.wvd`
  );
});

const wvd_combobox = document.getElementById("wvd-combobox");
wvd_combobox.addEventListener("change", async () => {
  await DeviceManager.saveSelectedWidevineDevice(
    wvd_combobox.options[wvd_combobox.selectedIndex].text
  );
});
// =================================================

// ================ Remote CDM ================
document.getElementById("remoteInput").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "OPEN_PICKER_REMOTE" });
  window.close();
});

const remote_remove = document.getElementById("remoteRemove");
remote_remove.addEventListener("click", async () => {
  await RemoteCDMManager.removeSelectedRemoteCDM();
  remote_combobox.innerHTML = "";
  await RemoteCDMManager.loadSetAllRemoteCDMs();
  const selected_option = remote_combobox.options[remote_combobox.selectedIndex];
  if (selected_option) {
    await RemoteCDMManager.saveSelectedRemoteCDM(selected_option.text);
  } else {
    await RemoteCDMManager.removeSelectedRemoteCDMKey();
  }
});

const remote_download = document.getElementById("remoteDownload");
remote_download.addEventListener("click", async () => {
  const remote_cdm = await RemoteCDMManager.getSelectedRemoteCDM();
  SettingsManager.downloadFile(
    await RemoteCDMManager.loadRemoteCDM(remote_cdm),
    `${remote_cdm}.json`
  );
});

const remote_combobox = document.getElementById("remote-combobox");
remote_combobox.addEventListener("change", async () => {
  await RemoteCDMManager.saveSelectedRemoteCDM(
    remote_combobox.options[remote_combobox.selectedIndex].text
  );
});
// ============================================

// ================ Command Options ================
const use_shaka = document.getElementById("use-shaka");
use_shaka.addEventListener("change", async () => {
  await SettingsManager.saveUseShakaPackager(use_shaka.checked);
});

const downloader_name = document.getElementById("downloader-name");
downloader_name.addEventListener("input", async (event) => {
  await SettingsManager.saveExecutableName(downloader_name.value);
});
// =================================================

// ================ Keys ================
const clear = document.getElementById("clear");
clear.addEventListener("click", async () => {
  chrome.runtime.sendMessage({ type: "CLEAR" });
  key_container.innerHTML = "";
});

// cria a linha de comando com --key …
async function createCommand(json, keyStringForCmd) {
  const metadata = JSON.parse(json);
  const headerString = Object.entries(metadata.headers)
    .map(([k, v]) => `-H "${k}: ${v.replace(/"/g, "'")}"`)
    .join(" ");
  return `${await SettingsManager.getExecutableName()} "${
    metadata.url
  }" ${headerString} ${keyStringForCmd} ${
    (await SettingsManager.getUseShakaPackager())
      ? "--use-shaka-packager "
      : ""
  }-M format=mkv`;
}

// renderiza cada log no painel
async function appendLog(result) {
  // prepara as strings de keys
  const keyStringForCmd = result.keys
    .map(k => `--key ${k.kid}:${k.k}`)
    .join(' ');
  const displayKeyString = result.keys
    .map(k => `${k.kid}:${k.k}`)
    .join(',');

  const date = new Date(result.timestamp * 1000);
  const dateString = date.toLocaleString();

  const logContainer = document.createElement('div');
  logContainer.classList.add('log-container');
  logContainer.innerHTML = `
    <button class="toggleButton">+</button>
    <div class="expandableDiv collapsed">
      <label class="always-visible right-bound">
        URL:<input type="text" class="text-box" value="${result.url}">
      </label>
      <label class="expanded-only right-bound">
        PSSH:<input type="text" class="text-box" value="${result.pssh_data}">
      </label>
      <label class="expanded-only right-bound key-copy">
        <a href="#" title="Click to copy">Keys:</a>
        <input type="text" class="text-box" value="${displayKeyString}" readonly>
      </label>
      <label class="expanded-only right-bound">
        Date:<input type="text" class="text-box" value="${dateString}">
      </label>
      ${result.manifests.length > 0 ? `
        <label class="expanded-only right-bound manifest-copy">
          <a href="#" title="Click to copy">Manifest:</a>
          <select id="manifest" class="text-box"></select>
        </label>
        <label class="expanded-only right-bound command-copy">
          <a href="#" title="Click to copy">Cmd:</a>
          <input type="text" id="command" class="text-box" readonly>
        </label>
        <label class="expanded-only right-bound final-url-copy">
          Final URL:<input type="text" id="finalUrl" class="text-box" readonly>
        </label>
      ` : '' }
    </div>`;

  // impede navegação e copia as Keys
  const keyLink = logContainer.querySelector('.key-copy a');
  keyLink.addEventListener('click', e => {
    e.preventDefault();
    navigator.clipboard.writeText(displayKeyString);
  });

  if (result.manifests.length > 0) {
    const select     = logContainer.querySelector('#manifest');
    const commandEl  = logContainer.querySelector('#command');
    const finalUrlEl = logContainer.querySelector('#finalUrl');

    // popula o select de manifests
    result.manifests.forEach(manifest => {
      const opt = new Option(
        `[${manifest.type}] ${manifest.url}`,
        JSON.stringify(manifest)
      );
      select.add(opt);
    });

    // atualiza comando e final URL ao trocar de manifesto
    async function updateFromSelection() {
  const manifest = JSON.parse(select.value);
  // atualiza o comando normalmente
  commandEl.value  = await createCommand(select.value, keyStringForCmd);

  // 1) retira qualquer query string original
  const urlNoParams = manifest.url.split('?')[0];
  // 2) monta finalUrl adicionando apenas o decrypt_key
  const finalUrl = `${urlNoParams}?decrypt_key=${displayKeyString}`;
  finalUrlEl.value = finalUrl;
}


    await updateFromSelection();
    select.addEventListener('change', updateFromSelection);

    // impede navegação e copia a Final URL
    const manifestLink = logContainer.querySelector('.manifest-copy a');
    manifestLink.addEventListener('click', e => {
      e.preventDefault();
      navigator.clipboard.writeText(finalUrlEl.value);
    });
  }

  // toggle expand/collapse
  const btn = logContainer.querySelector('.toggleButton');
  btn.addEventListener('click', () => {
    const div = btn.nextElementSibling;
    if (div.classList.contains('collapsed')) {
      btn.textContent = '–';
      div.classList.replace('collapsed', 'expanded');
    } else {
      btn.textContent = '+';
      div.classList.replace('expanded', 'collapsed');
    }
  });

  key_container.appendChild(logContainer);
}


chrome.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName === "local") {
    for (const [, values] of Object.entries(changes)) {
      await appendLog(values.newValue);
    }
  }
});

function checkLogs() {
  chrome.runtime.sendMessage({ type: "GET_LOGS" }, (response) => {
    if (response) {
      response.forEach(async (result) => {
        await appendLog(result);
      });
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  enabled.checked = await SettingsManager.getEnabled();
  SettingsManager.setDarkMode(await SettingsManager.getDarkMode());
  use_shaka.checked = await SettingsManager.getUseShakaPackager();
  downloader_name.value = await SettingsManager.getExecutableName();
  await SettingsManager.setSelectedDeviceType(
    await SettingsManager.getSelectedDeviceType()
  );
  await DeviceManager.loadSetAllWidevineDevices();
  await DeviceManager.selectWidevineDevice(
    await DeviceManager.getSelectedWidevineDevice()
  );
  await RemoteCDMManager.loadSetAllRemoteCDMs();
  await RemoteCDMManager.selectRemoteCDM(
    await RemoteCDMManager.getSelectedRemoteCDM()
  );
  checkLogs();
});
// ======================================



// ================ Export Streams e update ================
// ================ Export Streams e update ================
document.getElementById('export_xall').addEventListener('click', async () => {
  try {
    // 1) GET na API de stats
    const statsRes = await fetch('http://209.14.85.164/api/stream/stats', {
      headers: { 'Authorization': 'Token xf0FQbVtlHbkuZrceRuo2tEA' }
    });
    if (!statsRes.ok) throw new Error(`Falha ao buscar stats: ${statsRes.status}`);
    const stats = await statsRes.json();

    // 2) filtra pelas categorias desejadas
    const categoriasDesejadas = ['Disney', 'Prime Video'];
    const eventos = stats.filter(s => categoriasDesejadas.includes(s.category));
    if (eventos.length === 0) {
      return alert(`Nenhum stream de ${categoriasDesejadas.join(' e ')}`);
    }

    // 3) prompt para escolher ID
    const menu = eventos.map(e => `${e.id}: ${e.name}`).join('\n');
    const escolha = prompt(`Escolha um stream pelo ID:\n${menu}`);
    const streamId = parseInt(escolha, 10);
    if (!eventos.some(e => e.id === streamId)) {
      return alert('ID inválido');
    }

    // 4) pega FINAL URL direto do painel
    // 4) pega FINAL URL direto do painel e “apara” tudo
const finalUrlInput = document.getElementById('finalUrl');
if (!finalUrlInput || !finalUrlInput.value) {
  return alert('Nenhuma Final URL disponível. Expanda um registro e selecione um manifesto.');
}
const raw = finalUrlInput.value;

// tudo antes do primeiro "?"
const firstQ = raw.indexOf('?');
const base = firstQ >= 0 ? raw.substring(0, firstQ) : raw;

// tudo desde o último "?" (o decrypt_key vem por último)
const lastQ = raw.lastIndexOf('?');
const decryptParam = lastQ >= 0 ? raw.substring(lastQ) : '';

// monta a URL final correta
const finalUrl = base + decryptParam;


    // 5) POST source-update com finalUrl aparada …
    const updateRes = await fetch(
      `http://209.14.85.164/api/stream/${streamId}/source-update`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Token xf0FQbVtlHbkuZrceRuo2tEA'
        },
        body: JSON.stringify([ finalUrl ])
      }
    );
    if (!updateRes.ok) throw new Error(`Falha no source-update: ${updateRes.status}`);

    // 6) POST restart/start …
    const startRes = await fetch(
      `http://209.14.85.164/api/stream/${streamId}/start`,
      {
        method: 'POST',
        headers: {
          'Authorization': 'Token xf0FQbVtlHbkuZrceRuo2tEA'
        }
      }
    );
    if (!startRes.ok) throw new Error(`Falha ao reiniciar stream: ${startRes.status}`);

    alert('Stream atualizada e reiniciada com sucesso!');
  } catch (err) {
    console.error(err);
    alert('Ocorreu um erro: ' + err.message);
  }
});