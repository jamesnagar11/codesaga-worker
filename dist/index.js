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
const socket_io_client_1 = require("socket.io-client");
const path_1 = __importDefault(require("path"));
const fs_1 = require("fs");
const child_process_1 = require("child_process");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
let reconnectTimeout = null;
const client = (0, redis_1.createClient)({
    url: process.env.REDIS_URL,
    socket: {
        reconnectStrategy: retries => {
            if (retries > 5)
                return new Error('Too many retries but server still not being able to connect to server');
            return Math.min(retries * 50, 500);
        }
    }
});
client.on('error', (err) => {
    console.error('Redis Client Error:', err);
    if (!reconnectTimeout) {
        reconnectTimeout = setTimeout(() => __awaiter(void 0, void 0, void 0, function* () {
            reconnectTimeout = null;
            if (!client.isOpen && !client.isReady) {
                try {
                    yield connectRedis();
                }
                catch (error) {
                    console.log("Throttled Redis reconnection failed:", error);
                }
            }
        }), 3000);
    }
});
setInterval(() => {
    client.ping().catch(console.error);
}, 60000);
const socket = (0, socket_io_client_1.io)(`${process.env.SOCKET_URL}`, {
    transports: ['websocket', 'polling'],
    withCredentials: true
});
let map = new Map();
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
        if (client.isOpen || client.isReady) {
            console.log("Redis client already connected or connecting...");
            return;
        }
        try {
            yield client.connect();
            console.log("Connected to Redis server");
        }
        catch (error) {
            console.log("Error connecting to Redis: " + error);
            throw error;
        }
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
        try {
            const dirPath = path_1.default.join(__dirname, subfolder);
            const filePath = path_1.default.join(dirPath, fileName);
            yield fs_1.promises.writeFile(filePath, content, 'utf8');
        }
        catch (error) {
            console.log('Error writing to file');
            throw error;
        }
    });
}
function startWorker() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            socket.on('connect', () => {
                console.log('worker connected with id : ', socket.id);
            });
            yield connectRedis();
            while (true) {
                console.log('Waiting for new code...');
                const res = yield client.brPop('submissions', 0);
                if (!res) {
                    continue;
                }
                const obj = JSON.parse(res.element);
                const language = obj.language;
                let code = obj.code;
                let subfolder = '';
                let fileName = '';
                if (language === 'java') {
                    let headerFile = `import java.util.*;
    `;
                    code = headerFile + code;
                    fdPath = path_1.default.resolve(__dirname, '../JavaFd');
                    subfolder = '../JavaFd';
                    fileName = 'Solution.java';
                }
                else if (language === 'cpp') {
                    let headerFile = `#include <bits/stdc++.h>
#include "ListNode.h"
using namespace std;
`;
                    code = headerFile + code;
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
                    console.log('Unsupported Language');
                    continue;
                }
                yield copyStringToFile(subfolder, fileName, code);
                let status = 'Not started';
                try {
                    if (language === 'java') {
                        yield executeCommand(`javac -sourcepath ${fdPath} -d ${fdPath} ${fdPath}/${map.get(obj.problemTitle)}.java`, 'Compilation Error');
                        const runOutput = yield executeWithTimeout(`java -cp ${fdPath} ${map.get(obj.problemTitle)}`, 3500);
                        console.log(runOutput.stdout);
                        status = runOutput.stdout;
                        if (runOutput.stderr) {
                            console.log('Runtime Error : ', runOutput.stderr);
                            socket.emit('workerCallback', { status: runOutput.stderr, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics });
                            continue;
                        }
                    }
                    else if (language === 'cpp') {
                        yield executeCommand(`g++ -o ${fdPath}/${map.get(obj.problemTitle)} ${fdPath}/${map.get(obj.problemTitle)}.cpp`, 'Compilation Error');
                        const runOutput = yield executeWithTimeout(`${fdPath}/${map.get(obj.problemTitle)}`, 3500);
                        console.log(runOutput.stdout);
                        status = runOutput.stdout;
                        if (runOutput.stderr) {
                            console.log('Runtime Error : ', runOutput.stderr);
                            socket.emit('workerCallback', { status: runOutput.stderr, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics });
                            continue;
                        }
                    }
                    else if (language === 'python') {
                        // PYTHONPATH=../PythonFd python3 ../PythonFd/TwoSum.py
                        const runOutput = yield executeWithTimeout(`PYTHONPATH=${fdPath} python3 ${fdPath}/${map.get(obj.problemTitle)}.py`, 3500);
                        console.log(runOutput.stdout);
                        status = runOutput.stdout;
                        if (runOutput.stderr) {
                            console.log('Runtime Error : ', runOutput.stderr);
                            socket.emit('workerCallback', { status: runOutput.stderr, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics });
                            continue;
                        }
                    }
                }
                catch (error) {
                    if (error && error.message && error.message === 'TLE') {
                        console.log('TLE');
                        socket.emit('workerCallback', { status: 'TLE', language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics });
                        continue;
                    }
                    else {
                        console.log(error);
                        socket.emit('workerCallback', { status: error, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics });
                        continue;
                    }
                }
                socket.emit('workerCallback', { status: status, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics });
            }
        }
        catch (error) {
            console.log("Error starting worker: " + error);
        }
    });
}
