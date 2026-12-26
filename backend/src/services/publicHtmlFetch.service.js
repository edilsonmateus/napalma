import { lookup } from "node:dns";
import https from "node:https";
import { isIP } from "node:net";
import robotsParser from "robots-parser";
import { normalizePublicSourceUrl } from "./acquisitionSources.service.js";

const USER_AGENT = "77GiraGarimpeiroPilot/0.1";

function publicIp(address) {
  const family = isIP(address);
  if (family === 6) {
    const head = Number.parseInt(address.split(":")[0], 16);
    return head >= 0x2000 && head <= 0x3fff && !address.toLowerCase().startsWith("2001:db8:");
  }
  if (family !== 4) return false;
  const [a, b, c] = address.split(".").map(Number);
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 168 || (b === 0 && c <= 2))) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function publicLookup(hostname, options, callback) {
  lookup(hostname, { all: true }, (error, addresses) => {
    if (error) return callback(error);
    if (!addresses.length || addresses.some((item) => !publicIp(item.address))) return callback(new Error("Endereço de rede não público."));
    return options?.all ? callback(null, addresses) : callback(null, addresses[0].address, addresses[0].family);
  });
}

function requestPublicText(url, { accept, contentType, maxBytes, timeoutMs, missingAllowed = false }) {
  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: "GET",
      lookup: publicLookup,
      headers: { Accept: accept, "User-Agent": USER_AGENT }
    }, (response) => {
      if (missingAllowed && [404, 410].includes(response.statusCode)) {
        response.resume();
        resolve(null);
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`Fonte respondeu HTTP ${response.statusCode}.`));
        return;
      }
      if (!String(response.headers["content-type"] || "").toLowerCase().includes(contentType)) {
        response.resume();
        reject(new Error(`Fonte não retornou ${contentType}.`));
        return;
      }
      const chunks = [];
      let size = 0;
      response.on("error", reject);
      if (Number(response.headers["content-length"]) > maxBytes) {
        response.destroy(new Error("Página acima do limite de leitura."));
        return;
      }
      response.on("data", (chunk) => {
        size += chunk.length;
        if (size > maxBytes) { response.destroy(new Error("Página acima do limite de leitura.")); return; }
        chunks.push(chunk);
      });
      response.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error("Tempo limite da fonte excedido.")));
    request.on("error", reject);
    request.end();
  });
}

export function verifyRobotsPolicy(pageUrl, robotsText) {
  if (robotsText === null) return;
  const robotsUrl = new URL("/robots.txt", pageUrl).toString();
  const policy = robotsParser(robotsUrl, robotsText);
  if (policy.isAllowed(pageUrl, USER_AGENT) !== true) {
    throw new Error("A política robots.txt não autoriza a leitura desta página.");
  }
  const delaySeconds = policy.getCrawlDelay(USER_AGENT);
  if (delaySeconds !== undefined && (!Number.isFinite(delaySeconds) || delaySeconds > 0)) {
    throw new Error("A fonte declara Crawl-delay; o agendamento necessário ainda não está disponível no piloto.");
  }
}

export async function fetchPublicHtml(value, { maxBytes = 1_000_000, timeoutMs = 8_000 } = {}) {
  const url = normalizePublicSourceUrl(value);
  if (!url) throw new Error("URL pública HTTPS inválida.");
  const robotsUrl = new URL("/robots.txt", url).toString();
  const robotsText = await requestPublicText(robotsUrl, { accept: "text/plain", contentType: "text/plain", maxBytes: 512_000, timeoutMs, missingAllowed: true });
  verifyRobotsPolicy(url, robotsText);
  return requestPublicText(url, { accept: "text/html", contentType: "text/html", maxBytes, timeoutMs });
}
