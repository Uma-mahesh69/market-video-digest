"""Who may use the site during the private beta: the members list in Firestore.

The list is the `members` collection: one document per address, with the address as the document's id (for example
members/you@gmail.com). The security rules check it on every read and write, so adding or removing a document takes
effect at once, with no engine run. An address that is not there can sign in with Google but sees nothing, and can
save nothing. Removing a document removes that person's access; their own saved list stays, so they can still
download or delete it.

The team adds or removes people in the Firebase console (Firestore > members). The engine only reads the list."""


def current(store):
    """The member addresses in Firestore, lower case, as a set."""
    return {str(k).strip().lower() for k in (store.all("members") or {})}


def only_members(users, members):
    """The accounts whose sign-in address is on the list: the only ones the engine works for or emails."""
    return {uid: u for uid, u in (users or {}).items() if str((u or {}).get("email") or "").lower() in members}
