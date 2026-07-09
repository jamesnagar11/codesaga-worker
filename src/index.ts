import { createClient } from "redis";
import { io, Socket } from 'socket.io-client'
import path from "path";
import { promises as fs } from 'fs'
import { exec } from "child_process";
import dotenv from 'dotenv'
import { ClientToServerEvents, codeRequest, ServerToClientEvents } from "./types";
dotenv.config()

let reconnectTimeout: NodeJS.Timeout | null = null;

const client = createClient({
    url: process.env.REDIS_URL,
    socket: {
        reconnectStrategy: retries => {
            if(retries > 5) return new Error('Too many retries but server still not being able to connect to server')
                return Math.min(retries*50, 500)
        }
    }
})

client.on('error', (err) => {
    console.error('Redis Client Error:', err);
    if (!reconnectTimeout) {
        reconnectTimeout = setTimeout(async () => {
            reconnectTimeout = null;
            if (!client.isOpen && !client.isReady) {
                try {
                    await connectRedis();
                } catch (error) {
                    console.log("Throttled Redis reconnection failed:", error);
                }
            }
        }, 3000);
    }
});

setInterval(() => {
    client.ping().catch(console.error);
}, 60000);

const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(`${process.env.SOCKET_URL}`, {
    transports: ['websocket', 'polling'],
    withCredentials: true
})

let map = new Map()
map.set('two-sum', 'TwoSum')
map.set('add-two-numbers', 'AddTwoNumbers')
map.set('longest-common-prefix', 'LongestCommonPrefix')
map.set('median-of-two-sorted-arrays', 'MedianOfTwoSortedArrays')
map.set('regular-expression-matching','RegularExpressionMatching')
map.set('longest-substring-without-repeating-characters','LongestSubstringWithoutRepeatingCharacters')
map.set('letters-combinations-of-a-phone-number','LettersCombinationsOfANumber')
map.set('container-with-most-water','ContainerWithMostWater')
map.set('palindrome-number','PalindromeNumber')
map.set('remove-nth-node-from-end-of-list','RemoveNthNodeFromEndOfList')
map.set('longest-palindromic-substring','LongestPalindromicSubstring')

let fdPath = ''

async function connectRedis() {
    if (client.isOpen || client.isReady) {
        console.log("Redis client already connected or connecting...");
        return;
    }

    try {
        await client.connect();
        console.log("Connected to Redis server");
    } catch (error) {
        console.log("Error connecting to Redis: " + error);
        throw error;
    }
}


const executeCommand = (command: string, possibleError: string) => {
    return new Promise((resolve, reject) => {
        exec(command, (error, stdout, stderr) => {
            if(error) {
                reject(possibleError +" : "+error.message.split('error:')[1])
            }
            else {
                resolve({stdout: stdout.trim(), stderr: stderr.trim()})
            }
        })
    })
}
const executeWithTimeout = (command: string, timeout: number) => {
    return Promise.race([
        executeCommand(command, 'Runtime Error'), 
        new Promise((_, reject)=> {
            setTimeout(() => reject(new Error('TLE')), timeout)
        })
    ])
}
async function copyStringToFile(subfolder: string, fileName: string, content: string): Promise<void> {
    try {
        const dirPath = path.join(__dirname, subfolder);
        const filePath = path.join(dirPath, fileName);
        await fs.writeFile(filePath, content, 'utf8')
    } catch (error) {
        console.log('Error writing to file');
        throw error;
    }
}

export async function startWorker() {
    try {
        socket.on('connect', ()=> {
            console.log('worker connected with id : ', socket.id);
        })
        await connectRedis()

        while(true) {
            console.log('Waiting for new code...');
            const res = await client.brPop('submissions', 0)
            if(!res) {
                continue;
            }
            const obj: codeRequest = JSON.parse(res.element)
            
            const language = obj.language;
            let code = obj.code;
            let subfolder = ''
            let fileName = ''
    
            
            if(language === 'java') {
                let headerFile = `import java.util.*;
    `
                code = headerFile + code;
                fdPath = path.resolve(__dirname, '../JavaFd')
                subfolder = '../JavaFd'
                fileName = 'Solution.java'
            }
            else if(language === 'cpp') {
                let headerFile = `#include <bits/stdc++.h>
#include "ListNode.h"
using namespace std;
`
                code = headerFile + code;
                fdPath = path.resolve(__dirname, '../CppFd')
                subfolder = '../CppFd'
                fileName = 'Solution.cpp'
            }
            else if(language === 'python') {
                
                fdPath = path.resolve(__dirname, '../PythonFd')
                subfolder = '../PythonFd'
                fileName = 'Solution.py'
            }
            else {
                console.log('Unsupported Language');
                continue;
            }
            await copyStringToFile(subfolder, fileName, code)
            let status: string = 'Not started';
            try {
                if(language === 'java') {
                    await executeCommand(`javac -sourcepath ${fdPath} -d ${fdPath} ${fdPath}/${map.get(obj.problemTitle)}.java`, 'Compilation Error')
                    const runOutput: any  = await executeWithTimeout(
                        `java -cp ${fdPath} ${map.get(obj.problemTitle)}`,
                        3500
                    )
                    console.log(runOutput.stdout);
                    status = runOutput.stdout;
                    if(runOutput.stderr) {
                        console.log('Runtime Error : ', runOutput.stderr);
                        socket.emit('workerCallback', {status: runOutput.stderr as string, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics})
                        continue;
                    }
                }
                else if(language === 'cpp') {
                    await executeCommand(`g++ -o ${fdPath}/${map.get(obj.problemTitle)} ${fdPath}/${map.get(obj.problemTitle)}.cpp`, 'Compilation Error')
                    const runOutput: any = await executeWithTimeout(
                        `${fdPath}/${map.get(obj.problemTitle)}`,
                        3500
                    )
                    console.log(runOutput.stdout);
                    status = runOutput.stdout;
                    if(runOutput.stderr) {
                        console.log('Runtime Error : ', runOutput.stderr)
                        socket.emit('workerCallback', {status: runOutput.stderr as string, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics})
                        continue;
                    }
                }
                else if(language === 'python') {
                    // PYTHONPATH=../PythonFd python3 ../PythonFd/TwoSum.py
    
                    const runOutput: any = await executeWithTimeout(
                        `PYTHONPATH=${fdPath} python3 ${fdPath}/${map.get(obj.problemTitle)}.py`,
                        3500
                    )
                    console.log(runOutput.stdout);
                    status = runOutput.stdout;
                    if(runOutput.stderr) {
                        console.log('Runtime Error : ', runOutput.stderr)
                        socket.emit('workerCallback', {status: runOutput.stderr as string, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics})
                        continue;
                    }
                }
            } catch (error : any) {
                if(error && error.message && error.message === 'TLE') {
                    console.log('TLE')
                    socket.emit('workerCallback', {status: 'TLE', language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics})
                    continue;
                }
                else {
                    console.log(error)
                    socket.emit('workerCallback', {status: error as string, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics})
                    continue;
                }
            }
            socket.emit('workerCallback', {status: status, language: language, code: obj.code, socketId: obj.socketId, problemTitle: obj.problemTitle, runnerType: obj.runnerType, submissionTime: obj.submissionTime, userId: obj.userId, problemURL: obj.problemURL, difficulty: obj.difficulty, topics: obj.topics})
        }
        
    } catch (error) {
        console.log("Error starting worker: " + error);
    }
}