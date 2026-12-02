// A stand-in for the browser's XMLHttpRequest: the test decides when each upload progresses and ends.
export class FakeXhr {
  static sent: FakeXhr[] = [];

  readonly upload = new EventTarget();
  readonly events = new EventTarget();
  readonly headers: Record<string, string> = {};
  method = "";
  url = "";
  status = 0;
  aborted = false;

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  addEventListener(type: string, listener: EventListener) {
    this.events.addEventListener(type, listener);
  }

  send() {
    FakeXhr.sent.push(this);
  }

  abort() {
    this.aborted = true;
    this.events.dispatchEvent(new Event("abort"));
  }

  progress(loaded: number, total: number) {
    this.upload.dispatchEvent(
      new ProgressEvent("progress", { lengthComputable: true, loaded, total })
    );
  }

  finish(status = 200) {
    this.status = status;
    this.events.dispatchEvent(new Event("load"));
  }

  fail() {
    this.events.dispatchEvent(new Event("error"));
  }
}
