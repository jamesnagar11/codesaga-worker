export interface ServerToClientEvents {
  noArg: () => void;
  basicEmit: (a: number, b: string, c: Buffer) => void;
  withAck: (d: string, callback: (e: number) => void) => void;
  welcome: (arg: any) => void;
  personalMessage: (msg: string) => void; 
  workerCallback: (obj: CodeCallback) => void;
  codeResponse: (obj: CodeCallback) => void;

}

export interface ClientToServerEvents {
  hello: () => void;
  welcome: (arg: any) => void;
  message: (personId: string, roomId: string, msg: string) => void;
  joinRoom: (roomId:string) => void;
  workerCallback: (obj: CodeCallback) => void;
    codeResponse: (obj: CodeCallback) => void;

}

interface InterServerEvents {
  ping: () => void;
}

interface SocketData {
  name: string;
  age: number;
}


export type codeRequest = {
  language: string;
  code: string;
  socketId: string;
  problemTitle: string;
  runnerType: string;
  submissionTime: Date;
  userId: string;
  problemURL: string;
  difficulty: string;
  topics: string[] | undefined;
}

export type CodeCallback = {status: string, language: string, code: string, socketId: string,  problemTitle: string, runnerType: string, submissionTime: Date, userId: string, problemURL: string, difficulty: string, topics: string[] | undefined}