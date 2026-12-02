from types import SimpleNamespace

from app.core.auth_throttle import client_ip


def request(host="10.0.0.1", forwarded=None):
    headers = {} if forwarded is None else {"x-forwarded-for": forwarded}
    return SimpleNamespace(client=SimpleNamespace(host=host), headers=headers)


def test_without_proxies_the_header_is_ignored():
    assert client_ip(request("10.0.0.1", "1.2.3.4"), 0) == "10.0.0.1"


def test_one_proxy_the_last_entry_is_the_client():
    assert client_ip(request(forwarded="1.2.3.4"), 1) == "1.2.3.4"


def test_entries_written_by_the_client_are_not_trusted():
    assert client_ip(request(forwarded="6.6.6.6, 7.7.7.7, 1.2.3.4"), 1) == "1.2.3.4"


def test_two_proxies_skip_the_last_one():
    assert client_ip(request(forwarded="1.2.3.4, 172.16.0.9"), 2) == "1.2.3.4"
    assert client_ip(request(forwarded="9.9.9.9, 1.2.3.4, 172.16.0.9"), 2) == "1.2.3.4"


def test_a_header_with_too_few_entries_or_none_falls_back_to_the_peer():
    assert client_ip(request("10.0.0.1", "1.2.3.4"), 2) == "10.0.0.1"
    assert client_ip(request("10.0.0.1"), 1) == "10.0.0.1"
    assert client_ip(request("10.0.0.1", "  ,  "), 1) == "10.0.0.1"


def test_a_request_without_a_peer_is_unknown():
    assert client_ip(SimpleNamespace(client=None, headers={}), 0) == "unknown"