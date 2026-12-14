const http = require('node:http');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 8090);
const API_WEBHOOK_URL = process.env.API_WEBHOOK_URL || 'http://nginx:8080/api/v1/webhooks/psp';
const SECRET = process.env.PSP_WEBHOOK_SECRET || 'change_me_psp_hmac_secret';

function signPayload(timestamp, rawBody) {
  return crypto
    .createHmac('sha256', SECRET)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
}

async function sendSignedWebhook(payload) {
  const rawBody = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = signPayload(timestamp, rawBody);

  const response = await fetch(API_WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-PSP-Timestamp': timestamp,
      'X-PSP-Signature': signature,
    },
    body: rawBody,
  });

  return {
    status: response.status,
    body: await response.text(),
  };
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200);
    res.end(JSON.stringify({ status: 'ok', service: 'psp-simulator' }));
    return;
  }

  if (req.method === 'POST' && req.url === '/simulate') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body || '{}');
        const scenario = data.scenario || 'success'; // success | fail | failure | delay | replay
        const paymentId = data.payment_id || null;
        const reference = data.reference || null;
        const amountXof = Number(data.amount_xof || 0);
        const eventId = data.event_id || data.external_event_id || `evt_${crypto.randomUUID()}`;
        const resolvedEvent = data.event || (scenario === 'fail' || scenario === 'failure' ? 'funds_failed' : 'funds_confirmed');

        const webhookPayload = {
          reference,
          payment_id: paymentId,
          event: resolvedEvent,
          event_id: eventId,
          external_event_id: eventId,
          amount_xof: amountXof,
          status: resolvedEvent === 'funds_failed' ? 'FAILED' : 'SUCCEEDED',
          provider_reference: `PSP-${Date.now()}`,
        };

        if (scenario === 'delay') {
          setTimeout(() => {
            sendSignedWebhook(webhookPayload).catch((err) => console.error('Delay webhook error:', err));
          }, 4000);
          res.writeHead(202);
          res.end(JSON.stringify({ queued: true, scenario: 'delay', external_event_id: eventId }));
          return;
        }

        const firstResult = await sendSignedWebhook(webhookPayload);

        if (scenario === 'replay') {
          const replayResult = await sendSignedWebhook(webhookPayload);
          res.writeHead(200);
          res.end(JSON.stringify({
            scenario: 'replay',
            external_event_id: eventId,
            first: firstResult,
            replay: replayResult,
          }));
          return;
        }

        res.writeHead(200);
        res.end(JSON.stringify({
          scenario,
          external_event_id: eventId,
          webhook_result: firstResult,
        }));
      } catch (err) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Not Found' }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`PSP Simulator listening on port ${PORT}`);
});
