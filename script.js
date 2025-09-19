const API_KEY_COVALENT = "cqt_rQFW6RPTYmB6TgTPWhy9cRJHG9yV";  
const API_KEY_DOBBY = "fw_3ZWkesJfwvEW3fSJzEW9wKYd";
const MODEL = "accounts/sentientfoundation/models/dobby-unhinged-llama-3-3-70b-new";

const chains = [
  { id: 1, name: "Ethereum" },
  { id: 56, name: "BSC" },
  { id: 137, name: "Polygon" },
  { id: 43114, name: "Avalanche" },
  { id: 42161, name: "Arbitrum" },
  { id: 8453, name: "Base" }
];

async function fetchBalances(address, chainId) {
  const url = `https://api.covalenthq.com/v1/${chainId}/address/${address}/balances_v2/?key=${API_KEY_COVALENT}`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!data?.data?.items) return [];
    return data.data.items
      .filter(item => parseFloat(item.quote) > 0)
      .map(item => ({
        chain: chains.find(c => c.id === chainId)?.name || chainId,
        token: item.contract_ticker_symbol,
        name: item.contract_name,
        balance: parseFloat(item.balance) / Math.pow(10, item.contract_decimals),
        usd: parseFloat(item.quote)
      }));
  } catch(err) {
    console.error(`Error fetching chain ${chainId}:`, err);
    return [];
  }
}

function aggregateBalances(allBalances) {
  const map = {};
  allBalances.flat().forEach(item => {
    const key = item.token;
    if (!map[key]) map[key] = { token: item.token, name: item.name, balance: 0, usd: 0, chain: item.chain };
    map[key].balance += item.balance;
    map[key].usd += item.usd;
  });
  return Object.values(map)
    .sort((a,b) => b.usd - a.usd)
    .slice(0, 10);
}

function typeHTML(elementId, htmlContent, speed = 15) {
  const el = document.getElementById(elementId);
  el.innerHTML = "";

  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = htmlContent;
  const nodes = Array.from(tempDiv.childNodes);

  let nodeIndex = 0;
  function typeNode() {
    if (nodeIndex >= nodes.length) return;
    const node = nodes[nodeIndex];

    if (node.nodeType === Node.TEXT_NODE) {
      let i = 0;
      function typeText() {
        if (i < node.textContent.length) {
          el.innerHTML += node.textContent.charAt(i);
          i++;
          setTimeout(typeText, speed);
          document.getElementById("chatBox").scrollTop = document.getElementById("chatBox").scrollHeight;
        } else {
          nodeIndex++;
          typeNode();
        }
      }
      typeText();
    } else {
      el.appendChild(node.cloneNode(true));
      nodeIndex++;
      setTimeout(typeNode, speed);
    }
  }
  typeNode();
}

async function sendMessage() {
  const input = document.getElementById("userInput");
  const address = input.value.trim();
  if (!address) return;

  appendMessage("user", address);
  input.value = "";

  const walletRegex = /^0x[a-fA-F0-9]{40}$/;
  if (!walletRegex.test(address)) {
    appendMessage("bot", "⚠️ Please enter a valid wallet address (0x...)");
    return;
  }

  const chatBox = document.getElementById("chatBox");

  const uniqueId = "typingText-" + Date.now();
  const botDiv = document.createElement("div");
  botDiv.className = "message bot";
  botDiv.innerHTML = `<span id="${uniqueId}"></span><span class="cursor"></span>`;
  chatBox.appendChild(botDiv);
  chatBox.scrollTop = chatBox.scrollHeight;

  try {
    const balancesAllChains = await Promise.all(chains.map(c => fetchBalances(address, c.id)));
    const top10 = aggregateBalances(balancesAllChains);
    const totalUSD = top10.reduce((sum, t) => sum + t.usd, 0);

    let tableHTML = `<table>
      <thead><tr><th>Token</th><th>Chain</th><th>Balance</th><th>USD Value</th></tr></thead><tbody>`;
    top10.forEach(item => {
      tableHTML += `<tr>
        <td>${item.token}</td>
        <td>${item.chain}</td>
        <td>${item.balance.toFixed(4)}</td>
        <td>$${item.usd.toFixed(2)}</td>
      </tr>`;
    });
    tableHTML += `</tbody></table>`;

    const resp = await fetch("https://api.fireworks.ai/inference/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${API_KEY_DOBBY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: "You are Dobby - give insights on a crypto wallet portfolio. Mention strengths, risks, and notable points." },
          { role: "user", content: `Wallet: ${address}\nTotal USD: $${totalUSD.toFixed(2)}\nTop 10 Holdings:\n${JSON.stringify(top10, null, 2)}\nProvide a short opinion.` }
        ],
        max_tokens: 200
      })
    });

    const data = await resp.json();
    let opinion = data?.choices?.[0]?.message?.content || "";

    const fullHTML = `<b>Total Portfolio:</b> $${totalUSD.toFixed(2)}<br>${tableHTML}<br><b>Dobby's Opinion:</b> ${opinion}`;
    typeHTML(uniqueId, fullHTML, 15);

  } catch(err) {
    console.error(err);
    typeHTML(uniqueId, "⚠️ Error fetching wallet data.");
  }
}

function appendMessage(sender, text) {
  const chatBox = document.getElementById("chatBox");
  const div = document.createElement("div");
  div.className = `message ${sender}`;
  div.textContent = text;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

document.getElementById("sendBtn").addEventListener("click", sendMessage);
document.getElementById("userInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") sendMessage();
});
