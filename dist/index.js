"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startWorker = startWorker;
const redis_1 = require("redis");
const path_1 = __importDefault(require("path"));
const fs_1 = require("fs");
const child_process_1 = require("child_process");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
// ─── Redis client for brPop (blocking reads) ───────────────────────────────
const client = (0, redis_1.createClient)({
    url: process.env.REDIS_URL,
    socket: {
        reconnectStrategy: retries => {
            if (retries > 10)
                return new Error('Too many Redis reconnect retries');
            return Math.min(retries * 100, 2000);
        }
    }
});
// ─── Separate Redis client for PUBLISH (pub/sub clients cannot mix commands) ─
const publisher = (0, redis_1.createClient)({
    url: process.env.REDIS_URL,
    socket: {
        reconnectStrategy: retries => {
            if (retries > 10)
                return new Error('Too many Redis reconnect retries (publisher)');
            return Math.min(retries * 100, 2000);
        }
    }
});
client.on('error', (err) => console.error('[Worker] Redis client error:', err));
publisher.on('error', (err) => console.error('[Worker] Redis publisher error:', err));
// Keep connections alive
setInterval(() => { client.ping().catch(console.error); }, 60000);
setInterval(() => { publisher.ping().catch(console.error); }, 60000);
const map = new Map();
map.set('two-sum', 'TwoSum');
map.set('add-two-numbers', 'AddTwoNumbers');
map.set('longest-common-prefix', 'LongestCommonPrefix');
map.set('median-of-two-sorted-arrays', 'MedianOfTwoSortedArrays');
map.set('regular-expression-matching', 'RegularExpressionMatching');
map.set('longest-substring-without-repeating-characters', 'LongestSubstringWithoutRepeatingCharacters');
map.set('letters-combinations-of-a-phone-number', 'LettersCombinationsOfANumber');
map.set('container-with-most-water', 'ContainerWithMostWater');
map.set('palindrome-number', 'PalindromeNumber');
map.set('remove-nth-node-from-end-of-list', 'RemoveNthNodeFromEndOfList');
map.set('longest-palindromic-substring', 'LongestPalindromicSubstring');
let fdPath = '';
function connectRedis() {
    return __awaiter(this, void 0, void 0, function* () {
        if (client.isOpen || client.isReady)
            return;
        yield client.connect();
        console.log('[Worker] Connected to Redis (consumer)');
    });
}
function connectPublisher() {
    return __awaiter(this, void 0, void 0, function* () {
        if (publisher.isOpen || publisher.isReady)
            return;
        yield publisher.connect();
        console.log('[Worker] Connected to Redis (publisher)');
    });
}
const executeCommand = (command, possibleError) => {
    return new Promise((resolve, reject) => {
        (0, child_process_1.exec)(command, (error, stdout, stderr) => {
            if (error) {
                reject(possibleError + " : " + error.message.split('error:')[1]);
            }
            else {
                resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
            }
        });
    });
};
const executeWithTimeout = (command, timeout) => {
    return Promise.race([
        executeCommand(command, 'Runtime Error'),
        new Promise((_, reject) => {
            setTimeout(() => reject(new Error('TLE')), timeout);
        })
    ]);
};
function copyStringToFile(subfolder, fileName, content) {
    return __awaiter(this, void 0, void 0, function* () {
        const dirPath = path_1.default.join(__dirname, subfolder);
        const filePath = path_1.default.join(dirPath, fileName);
        yield fs_1.promises.writeFile(filePath, content, 'utf8');
    });
}
/**
 * Publish result to Redis Pub/Sub channel 'workerResults'.
 * The socket server subscribes to this channel and forwards to the browser.
 */
function publishResult(result) {
    return __awaiter(this, void 0, void 0, function* () {
        const payload = JSON.stringify(result);
        console.log('[Worker] Publishing result to workerResults channel:', JSON.stringify(result).slice(0, 120));
        yield publisher.publish('workerResults', payload);
    });
}
function startWorker() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            yield connectRedis();
            yield connectPublisher();
            while (true) {
                console.log('[Worker] Waiting for new code...');
                const res = yield client.brPop('submissions', 0);
                if (!res)
                    continue;
                const obj = JSON.parse(res.element);
                console.log(`[Worker] Job received — lang: ${obj.language}, socketId: ${obj.socketId}`);
                const language = obj.language;
                let code = obj.code;
                let subfolder = '';
                let fileName = '';
                if (language === 'java') {
                    code = `import java.util.*;\n` + code;
                    fdPath = path_1.default.resolve(__dirname, '../JavaFd');
                    subfolder = '../JavaFd';
                    fileName = 'Solution.java';
                }
                else if (language === 'cpp') {
                    code = `#include <bits/stdc++.h>\n#include "ListNode.h"\nusing namespace std;\n` + code;
                    fdPath = path_1.default.resolve(__dirname, '../CppFd');
                    subfolder = '../CppFd';
                    fileName = 'Solution.cpp';
                }
                else if (language === 'python') {
                    fdPath = path_1.default.resolve(__dirname, '../PythonFd');
                    subfolder = '../PythonFd';
                    fileName = 'Solution.py';
                }
                else {
                    console.log('[Worker] Unsupported language:', language);
                    continue;
                }
                yield copyStringToFile(subfolder, fileName, code);
                const baseResult = {
                    language,
                    code: obj.code,
                    socketId: obj.socketId,
                    problemTitle: obj.problemTitle,
                    runnerType: obj.runnerType,
                    submissionTime: obj.submissionTime,
                    userId: obj.userId,
                    problemURL: obj.problemURL,
                    difficulty: obj.difficulty,
                    topics: obj.topics,
                };
                let status = 'Not started';
                try {
                    if (language === 'java') {
                        yield executeCommand(`javac -sourcepath ${fdPath} -d ${fdPath} ${fdPath}/${map.get(obj.problemTitle)}.java`, 'Compilation Error');
                        const runOutput = yield executeWithTimeout(`java -cp ${fdPath} ${map.get(obj.problemTitle)}`, 3500);
                        console.log('[Worker] stdout:', runOutput.stdout);
                        status = runOutput.stdout;
                        if (runOutput.stderr) {
                            yield publishResult(Object.assign(Object.assign({}, baseResult), { status: runOutput.stderr }));
                            continue;
                        }
                    }
                    else if (language === 'cpp') {
                        yield executeCommand(`g++ -o ${fdPath}/${map.get(obj.problemTitle)} ${fdPath}/${map.get(obj.problemTitle)}.cpp`, 'Compilation Error');
                        const runOutput = yield executeWithTimeout(`${fdPath}/${map.get(obj.problemTitle)}`, 3500);
                        console.log('[Worker] stdout:', runOutput.stdout);
                        status = runOutput.stdout;
                        if (runOutput.stderr) {
                            yield publishResult(Object.assign(Object.assign({}, baseResult), { status: runOutput.stderr }));
                            continue;
                        }
                    }
                    else if (language === 'python') {
                        const runOutput = yield executeWithTimeout(`PYTHONPATH=${fdPath} python3 ${fdPath}/${map.get(obj.problemTitle)}.py`, 3500);
                        console.log('[Worker] stdout:', runOutput.stdout);
                        status = runOutput.stdout;
                        if (runOutput.stderr) {
                            yield publishResult(Object.assign(Object.assign({}, baseResult), { status: runOutput.stderr }));
                            continue;
                        }
                    }
                }
                catch (error) {
                    const errStatus = ((error === null || error === void 0 ? void 0 : error.message) === 'TLE') ? 'TLE' : String(error);
                    console.log('[Worker] Execution error:', errStatus);
                    yield publishResult(Object.assign(Object.assign({}, baseResult), { status: errStatus }));
                    continue;
                }
                console.log(`[Worker] Done — status: "${status}", sending to socketId: ${obj.socketId}`);
                yield publishResult(Object.assign(Object.assign({}, baseResult), { status }));
            }
        }
        catch (error) {
            console.log('[Worker] Fatal error:', error);
        }
    });
}
startWorker();
