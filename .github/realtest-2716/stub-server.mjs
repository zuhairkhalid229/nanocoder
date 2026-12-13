// Minimal OpenAI-compatible server for a real `nanocoder run`: it records each
// chat request, answers the first with a read_file tool call and the rest with
// plain text, so one run sends at least two requests in the same session.
import {createServer} from 'node:http';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const logDir = process.env.STUB_LOG_DIR ?? 'stub-log';
mkdirSync(logDir, {recursive: true});
let n = 0;

function send(res, stream, message, finish) {
	if (!stream) {
		res.writeHead(200, {'content-type': 'application/json'});
		res.end(JSON.stringify({
			id: `c${n}`, object: 'chat.completion', created: 0, model: 'stub-model',
			choices: [{index: 0, message, finish_reason: finish}],
			usage: {prompt_tokens: 1, completion_tokens: 1, total_tokens: 2},
		}));
		return;
	}
	res.writeHead(200, {'content-type': 'text/event-stream'});
	const chunk = delta => `data: ${JSON.stringify({id: `c${n}`, object: 'chat.completion.chunk', created: 0, model: 'stub-model', choices: [{index: 0, delta, finish_reason: null}]})}\n\n`;
	if (message.tool_calls) {
		res.write(chunk({role: 'assistant', tool_calls: message.tool_calls.map((c, index) => ({index, ...c}))}));
	} else {
		res.write(chunk({role: 'assistant', content: message.content}));
	}
	res.write(`data: ${JSON.stringify({id: `c${n}`, object: 'chat.completion.chunk', created: 0, model: 'stub-model', choices: [{index: 0, delta: {}, finish_reason: finish}], usage: {prompt_tokens: 1, completion_tokens: 1, total_tokens: 2}})}\n\n`);
	res.end('data: [DONE]\n\n');
}

createServer((req, res) => {
	let body = '';
	req.on('data', d => (body += d));
	req.on('end', () => {
		if (req.method === 'GET' && req.url.endsWith('/models')) {
			res.writeHead(200, {'content-type': 'application/json'});
			res.end(JSON.stringify({object: 'list', data: [{id: 'stub-model', object: 'model'}]}));
			return;
		}
		if (!req.url.endsWith('/chat/completions')) {
			res.writeHead(404);
			res.end();
			return;
		}
		n++;
		const parsed = JSON.parse(body || '{}');
		writeFileSync(join(logDir, `request-${n}.json`), JSON.stringify(parsed, null, 2));
		if (n === 1) {
			send(res, parsed.stream, {role: 'assistant', content: null, tool_calls: [{id: 'call_1', type: 'function', function: {name: 'read_file', arguments: JSON.stringify({path: 'package.json'})}}]}, 'tool_calls');
		} else {
			send(res, parsed.stream, {role: 'assistant', content: 'Done.'}, 'stop');
		}
	});
}).listen(8099, '127.0.0.1', () => console.log('stub listening on 8099'));
