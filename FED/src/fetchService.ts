import { GET_REQUEST, READY_STATE_OK, RESPONSE_STATUS_OK, ENDPOINT } from './constants';
import type { ServerResponse } from './serverResponse';

export function fetchMediumRSSFeed(username: string): Promise<ServerResponse> | undefined {
  if (username.length === 0) {
    return undefined;
  }

  return fetchArticles(username);
}

function fetchArticles(username: string): Promise<ServerResponse> {
  const request: XMLHttpRequest = new XMLHttpRequest();
  const url = ENDPOINT + encodeURIComponent(username);
  request.open(GET_REQUEST, url);
  request.setRequestHeader('Content-Type', 'application/json');

  return new Promise<ServerResponse>(function (resolve, reject) {
    request.onreadystatechange = function () {
      if (this.readyState === READY_STATE_OK && this.status === RESPONSE_STATUS_OK) {
        try {
          const response: ServerResponse = JSON.parse(this.responseText);
          resolve(response);
        } catch (exception) {
          reject('The server returned an invalid response.');
        }
      } else if (this.readyState === READY_STATE_OK && this.status !== RESPONSE_STATUS_OK) {
        const errorMsg = this.statusText ? this.statusText : 'Error in response';
        reject(errorMsg);
      }
    };

    try {
      request.send(null);
    } catch (exception) {
      reject('Unable to send the request. Please try again.');
    }
  });
}
