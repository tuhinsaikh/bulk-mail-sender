import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

export async function GET(request: Request) {
    const session: any = await getServerSession(authOptions);

    if (!session || !session.accessToken) {
        return NextResponse.json({ error: "Unauthorized or missing access token" }, { status: 401 });
    }

    try {
        // Fetch user groups from Microsoft Graph
        const response = await fetch("https://graph.microsoft.com/v1.0/me/memberOf", {
            headers: {
                Authorization: `Bearer ${session.accessToken}`,
            },
        });

        if (!response.ok) {
            const errorData = await response.json();
            return NextResponse.json({ error: "Failed to fetch groups from Microsoft Graph", details: errorData }, { status: response.status });
        }

        const data = await response.json();
        // Filter to just group types (memberOf returns directoryRoles and other things too)
        const groups = data.value.filter((item: any) => item['@odata.type'] === '#microsoft.graph.group');

        return NextResponse.json({ groups });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
