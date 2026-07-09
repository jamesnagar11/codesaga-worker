import { createClient } from "redis";
import path from "path";
import { promises as fs } from 'fs'
import { exec } from "child_process";
import dotenv from 'dotenv'
import { codeRequest } from "./types";
dotenv.config()

// ─── Redis client for brPop (blocking reads) ───────────────────────────────
const client = createClient({
    url: process.env.REDIS_URL,
    socket: {
        reconnectStrategy: retries => {
            if (retries > 10) return new Error('Too many Redis reconnect retries')
            return Math.min(retries * 100, 2000)
        }
    }
})

// ─── Separate Redis client for PUBLISH (pub/sub clients cannot mix commands) ─
const publisher = createClient({
    url: process.env.REDIS_URL,
    socket: {
        reconnectStrategy: retries => {
            if (retries > 10) return new Error('Too many Redis reconnect retries (publisher)')
            return Math.min(retries * 100, 2000)
        }
    }
})

client.on('error', (err) => console.error('[Worker] Redis client error:', err))
publisher.on('error', (err) => console.error('[Worker] Redis publisher error:', err))

// Keep connections alive
setInterval(() => { client.ping().catch(console.error) }, 60000)
setInterval(() => { publisher.ping().catch(console.error) }, 60000)

const map = new Map<string, string>()
map.set('two-sum', 'TwoSum')
map.set('add-two-numbers', 'AddTwoNumbers')
map.set('longest-common-prefix', 'LongestCommonPrefix')
map.set('median-of-two-sorted-arrays', 'MedianOfTwoSortedArrays')
map.set('regular-expression-matching', 'RegularExpressionMatching')
map.set('longest-substring-without-repeating-characters', 'LongestSubstringWithoutRepeatingCharacters')
map.set('letters-combinations-of-a-phone-number', 'LettersCombinationsOfANumber')
map.set('container-with-most-water', 'ContainerWithMostWater')
map.set('palindrome-number', 'PalindromeNumber')
map.set('remove-nth-node-from-end-of-list', 'RemoveNthNodeFromEndOfList')
map.set('longest-palindromic-substring', 'LongestPalindromicSubstring')

let fdPath = ''

async function connectRedis() {
    if (client.isOpen || client.isReady) return
    await client.connect()
    console.log('[Worker] Connected to Redis (consumer)')
}

async function connectPublisher() {
    if (publisher.isOpen || publisher.isReady) return
    await publisher.connect()
    console.log('[Worker] Connected to Redis (publisher)')
}

const executeCommand = (command: string, possibleError: string) => {
    return new Promise((resolve, reject) => {
        exec(command, (error, stdout, stderr) => {
            if (error) {
                reject(possibleError + " : " + error.message.split('error:')[1])
            } else {
                resolve({ stdout: stdout.trim(), stderr: stderr.trim() })
            }
        })
    })
}

const executeWithTimeout = (command: string, timeout: number) => {
    return Promise.race([
        executeCommand(command, 'Runtime Error'),
        new Promise((_, reject) => {
            setTimeout(() => reject(new Error('TLE')), timeout)
        })
    ])
}

async function copyStringToFile(subfolder: string, fileName: string, content: string): Promise<void> {
    const dirPath = path.join(__dirname, subfolder)
    const filePath = path.join(dirPath, fileName)
    await fs.writeFile(filePath, content, 'utf8')
}

/**
 * Publish result to Redis Pub/Sub channel 'workerResults'.
 * The socket server subscribes to this channel and forwards to the browser.
 */
async function publishResult(result: object) {
    const payload = JSON.stringify(result)
    console.log('[Worker] Publishing result to workerResults channel:', JSON.stringify(result).slice(0, 120))
    await publisher.publish('workerResults', payload)
}

export async function startWorker() {
    try {
        await connectRedis()
        await connectPublisher()

        while (true) {
            console.log('[Worker] Waiting for new code...')
            const res = await client.brPop('submissions', 0)
            if (!res) continue

            const obj: codeRequest = JSON.parse(res.element)
            console.log(`[Worker] Job received — lang: ${obj.language}, socketId: ${obj.socketId}`)

            const language = obj.language
            let code = obj.code
            let subfolder = ''
            let fileName = ''

            if (language === 'java') {
                code = `import java.util.*;\n` + code
                fdPath = path.resolve(__dirname, '../JavaFd')
                subfolder = '../JavaFd'
                fileName = 'Solution.java'
            } else if (language === 'cpp') {
                code = `#include <bits/stdc++.h>\n#include "ListNode.h"\nusing namespace std;\n` + code
                fdPath = path.resolve(__dirname, '../CppFd')
                subfolder = '../CppFd'
                fileName = 'Solution.cpp'
            } else if (language === 'python') {
                fdPath = path.resolve(__dirname, '../PythonFd')
                subfolder = '../PythonFd'
                fileName = 'Solution.py'
            } else {
                console.log('[Worker] Unsupported language:', language)
                continue
            }

            await copyStringToFile(subfolder, fileName, code)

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
            }

            let status = 'Not started'
            try {
                if (language === 'java') {
                    await executeCommand(
                        `javac -sourcepath ${fdPath} -d ${fdPath} ${fdPath}/${map.get(obj.problemTitle)}.java`,
                        'Compilation Error'
                    )
                    const runOutput: any = await executeWithTimeout(
                        `java -cp ${fdPath} ${map.get(obj.problemTitle)}`,
                        3500
                    )
                    console.log('[Worker] stdout:', runOutput.stdout)
                    status = runOutput.stdout
                    if (runOutput.stderr) {
                        await publishResult({ ...baseResult, status: runOutput.stderr })
                        continue
                    }
                } else if (language === 'cpp') {
                    await executeCommand(
                        `g++ -o ${fdPath}/${map.get(obj.problemTitle)} ${fdPath}/${map.get(obj.problemTitle)}.cpp`,
                        'Compilation Error'
                    )
                    const runOutput: any = await executeWithTimeout(
                        `${fdPath}/${map.get(obj.problemTitle)}`,
                        3500
                    )
                    console.log('[Worker] stdout:', runOutput.stdout)
                    status = runOutput.stdout
                    if (runOutput.stderr) {
                        await publishResult({ ...baseResult, status: runOutput.stderr })
                        continue
                    }
                } else if (language === 'python') {
                    const runOutput: any = await executeWithTimeout(
                        `PYTHONPATH=${fdPath} python3 ${fdPath}/${map.get(obj.problemTitle)}.py`,
                        3500
                    )
                    console.log('[Worker] stdout:', runOutput.stdout)
                    status = runOutput.stdout
                    if (runOutput.stderr) {
                        await publishResult({ ...baseResult, status: runOutput.stderr })
                        continue
                    }
                }
            } catch (error: any) {
                const errStatus = (error?.message === 'TLE') ? 'TLE' : String(error)
                console.log('[Worker] Execution error:', errStatus)
                await publishResult({ ...baseResult, status: errStatus })
                continue
            }

            console.log(`[Worker] Done — status: "${status}", sending to socketId: ${obj.socketId}`)
            await publishResult({ ...baseResult, status })
        }
    } catch (error) {
        console.log('[Worker] Fatal error:', error)
    }
}

startWorker()